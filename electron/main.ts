/**
 * Electron main process for MyOsteoFlow desktop application.
 *
 * Responsibilities:
 * - Launch a local Next.js server
 * - Create the application window
 * - Run background cron jobs (follow-up emails, inbox checking)
 * - Handle auto-updates via GitHub Releases
 * - Handle application lifecycle
 */

import { app, BrowserWindow, Menu, shell, dialog, Notification, ipcMain, session } from 'electron'
import path from 'path'
import { mkdirSync } from 'fs'
import crypto from 'crypto'
import { exec } from 'child_process'
import { startCronJobs, stopCronJobs } from './cron'


// Polyfill diagnostics_channel.tracingChannel for Node.js 18 (Electron 28).
// nodemailer v7+ requires this API which was added in Node.js 20.
// Without this polyfill, any email-related API call crashes with:
//   "diagChan.tracingChannel is not a function"
{
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const dc = require('diagnostics_channel')
  if (typeof dc.tracingChannel !== 'function') {
    const noop = () => {}
    const noopChannel = {
      subscribe: noop, unsubscribe: noop, publish: noop,
      hasSubscribers: false, bindStore: noop, unbindStore: noop,
    }
    dc.tracingChannel = () => ({
      start: { ...noopChannel },
      end: { ...noopChannel },
      asyncStart: { ...noopChannel },
      asyncEnd: { ...noopChannel },
      error: { ...noopChannel },
      subscribe: noop,
      unsubscribe: noop,
      traceSync: (fn: any, _ctx: any, thisArg: any, ...args: any[]) => fn.apply(thisArg, args),
      tracePromise: (fn: any, _ctx: any, thisArg: any, ...args: any[]) => fn.apply(thisArg, args),
      traceCallback: (fn: any, _pos: any, _ctx: any, thisArg: any, ...args: any[]) => fn.apply(thisArg, args),
    })
    console.log('[Electron] Installed diagnostics_channel.tracingChannel polyfill')
  }
}

const trial = !app.isPackaged && process.env.OSTEOFLOW_TRIAL === '1'
if (trial) {
  const profile = path.join(app.getPath('appData'), 'Osteoflow-Essai', 'Electron')
  mkdirSync(profile, { recursive: true })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
}

// Enforce single instance — prevent multiple MyOsteoFlow processes.
// If another instance is already running, focus its window and quit this one.
const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
  app.quit()
}

// Local API token: the embedded HTTP server listens on 127.0.0.1, which any
// other local process — or a malicious webpage the user visits while the app
// is running — could otherwise call directly to read/wipe the patient
// database. Generated fresh per launch, kept only in memory, and required by
// every sensitive route (see src/lib/server/local-auth.ts). The renderer
// fetches it once via IPC (see preload.ts) and attaches it to its requests.
const LOCAL_API_TOKEN = crypto.randomBytes(32).toString('hex')
process.env.LOCAL_API_TOKEN = LOCAL_API_TOKEN
ipcMain.handle('get-local-api-token', () => LOCAL_API_TOKEN)

// Next.js server
let nextServer: any = null
let mainWindow: BrowserWindow | null = null
const localHost = trial ? '127.0.0.1' : 'localhost'
const BASE_PORT = trial ? 3466 : 3456
let PORT = BASE_PORT
const isDev = !app.isPackaged

/**
 * Find a free port starting from BASE_PORT. A leftover zombie process or
 * another app on 3456 used to make the app exit silently — instead, walk
 * up to 10 ports before giving up.
 */
async function findFreePort(startPort: number): Promise<number> {
  const net = await import('net')
  for (let port = startPort; port < startPort + 10; port++) {
    const free = await new Promise<boolean>((resolve) => {
      const tester = net.createServer()
      tester.once('error', () => resolve(false))
      tester.once('listening', () => tester.close(() => resolve(true)))
      tester.listen(port, 'localhost')
    })
    if (free) return port
  }
  throw new Error(`Aucun port disponible entre ${startPort} et ${startPort + 9}`)
}

/**
 * Wait for a local HTTP server to respond on the given port.
 * Polls every `interval` ms, up to `timeout` ms total.
 */
async function waitForServer(port: number, timeout = 120000, interval = 500): Promise<void> {
  const http = await import('http')
  const start = Date.now()

  while (Date.now() - start < timeout) {
    try {
      await new Promise<void>((resolve, reject) => {
        const req = http.get(`http://${localHost}:${port}/`, (res) => {
          res.resume()
          resolve()
        })
        req.on('error', reject)
        req.setTimeout(1000, () => {
          req.destroy()
          reject(new Error('timeout'))
        })
      })
      return // Server is ready
    } catch {
      await new Promise((r) => setTimeout(r, interval))
    }
  }

  throw new Error(`Server on port ${port} did not respond within ${timeout}ms`)
}

/**
 * Start the Next.js server programmatically.
 */
async function startNextServer(): Promise<void> {
  const http = await import('http')

  // In dev mode (launched via concurrently), the Next.js dev server is already
  // running on the port. Wait for it to be ready before proceeding.
  if (isDev) {
    console.log('[Electron] Dev mode — waiting for dev server on port', PORT)
    await waitForServer(PORT)
    console.log('[Electron] Dev server is ready')
    return
  }

  {
    // Production: use NextServer directly (avoids spawning npm/npx)
    const appDir = path.join(__dirname, '..')

    // Ensure NODE_ENV is set and CWD points to the app root so Next.js
    // can resolve assets correctly in the packaged app.
    // With asar enabled, .next/ is unpacked to app.asar.unpacked/ — use
    // that real directory for chdir since the OS can't chdir into an asar file.
    ;(process.env as any).NODE_ENV = 'production'
    const realDir = appDir.endsWith('.asar')
      ? appDir + '.unpacked'
      : appDir
    process.chdir(realDir)

    // Register the app's node_modules in Node.js module resolution paths.
    // Next.js serverExternalPackages (better-sqlite3) are loaded via require()
    // from compiled code in .next/server/. Without this, Node.js may not walk
    // up far enough to find node_modules at the app root.
    const nodeModulesPath = path.join(appDir, 'node_modules')
    process.env.NODE_PATH = [
      nodeModulesPath,
      process.env.NODE_PATH,
    ].filter(Boolean).join(path.delimiter)
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Module = require('module')
    Module.Module._initPaths()

    // Patch Node.js module resolution to handle Turbopack's hashed external
    // module names. Turbopack (Next.js 16) appends a hash to external module
    // names in compiled output (e.g., "better-sqlite3-90e2652d1716b047" instead
    // of "better-sqlite3"). This patch strips the hash on resolution failure
    // and retries with the original module name.
    const originalResolve = Module.Module._resolveFilename
    Module.Module._resolveFilename = function(request: string, ...args: unknown[]) {
      try {
        return originalResolve.call(this, request, ...args)
      } catch (err: unknown) {
        const stripped = request.replace(/-[a-f0-9]{16,}$/, '')
        if (stripped !== request) {
          return originalResolve.call(this, stripped, ...args)
        }
        throw err
      }
    }

    const fs = await import('fs')
    const configPath = path.join(realDir, '.next', 'required-server-files.json')
    const requiredServerFiles = JSON.parse(fs.readFileSync(configPath, 'utf8'))

    const conf = {
      ...requiredServerFiles.config,
      distDir: '.next',
      customServer: true,
    }

    const NextServer = require('next/dist/server/next-server').default
    const nextApp = new NextServer({
      hostname: 'localhost',
      port: PORT,
      dir: realDir,
      dev: false,
      conf,
    })

    const handle = nextApp.getRequestHandler()

    // MIME types for static file serving
    const MIME_TYPES: Record<string, string> = {
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.map': 'application/json',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.eot': 'application/vnd.ms-fontobject',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.gif': 'image/gif',
      '.ico': 'image/x-icon',
      '.webp': 'image/webp',
      '.txt': 'text/plain',
    }

    nextServer = http.createServer(async (req: any, res: any) => {
      const reqUrl = req.url || '/'

      // Serve /_next/static/* files directly from .next/static/ on disk.
      // This bypasses NextServer's internal path resolution which can fail
      // in packaged Electron apps.
      if (reqUrl.startsWith('/_next/static/')) {
        let relativePath = reqUrl.replace('/_next/static/', '').split('?')[0]
        try { relativePath = decodeURIComponent(relativePath) } catch { /* keep raw */ }
        const staticBase = path.join(realDir, '.next', 'static')
        const filePath = path.join(staticBase, relativePath)
        // Anti path-traversal : le chemin résolu doit rester sous .next/static
        if (filePath === staticBase || filePath.startsWith(staticBase + path.sep)) {
          try {
            const data = fs.readFileSync(filePath)
            const ext = path.extname(filePath)
            res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream')
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
            res.end(data)
            return
          } catch {
            // File not found, fall through to NextServer
          }
        }
      }

      // Serve public/ static files directly (icon.png, etc.)
      // Next.js can't find them in packaged Electron apps without this.
      let cleanUrl = reqUrl.split('?')[0]
      try { cleanUrl = decodeURIComponent(cleanUrl) } catch { /* keep raw */ }
      if (!cleanUrl.startsWith('/_next/') && !cleanUrl.startsWith('/api/')) {
        const publicBase = path.join(realDir, 'public')
        const publicPath = path.join(publicBase, cleanUrl)
        // Anti path-traversal : le chemin résolu doit rester sous public/
        if (publicPath === publicBase || publicPath.startsWith(publicBase + path.sep)) {
          try {
            const data = fs.readFileSync(publicPath)
            const ext = path.extname(publicPath)
            res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream')
            res.setHeader('Cache-Control', 'public, max-age=3600')
            res.end(data)
            return
          } catch {
            // Not a public file, fall through to NextServer
          }
        }
      }

      try {
        await handle(req, res)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'
        console.error('[NextServer] Request error:', message)
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: message }))
      }
    })
  }

  await new Promise<void>((resolve, reject) => {
    nextServer.on('error', (err: NodeJS.ErrnoException) => {
      reject(err)
    })
    // Écoute UNIQUEMENT sur la boucle locale (127.0.0.1) — jamais 0.0.0.0.
    // Sans cela, l'API (données patients) serait joignable depuis le réseau local.
    nextServer.listen(PORT, '127.0.0.1', () => {
      console.log(`[Electron] Next.js server running on http://127.0.0.1:${PORT}`)
      resolve()
    })
  })
}

/**
 * Inline splash screen shown instantly while Next.js boots.
 */
const SPLASH_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`<!DOCTYPE html>
<html><head><style>
  body { margin:0; height:100vh; display:flex; align-items:center; justify-content:center;
         background:#f8fafc; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; color:#334155; }
  .c { text-align:center; max-width:420px; padding:0 24px; }
  h1 { font-size:28px; font-weight:600; margin-bottom:12px; }
  p { font-size:14px; color:#94a3b8; margin-bottom:24px; min-height:20px; transition:opacity .3s; }
  .spinner { width:32px; height:32px; border:3px solid #e2e8f0; border-top-color:#6366f1;
             border-radius:50%; animation:spin .8s linear infinite; margin:0 auto; }
  @keyframes spin { to { transform:rotate(360deg) } }
</style></head><body><div class="c">
  <h1>MyOsteoFlow</h1><p id="msg">Chargement en cours…</p><div class="spinner"></div>
</div>
<script>
  // Reassure the user during long startups (DB migration, antivirus scan
  // after an update) — a frozen "Chargement…" looks like a crash.
  var msgs = [
    [8000,  "Démarrage en cours… cela peut prendre un peu plus de temps après une mise à jour."],
    [20000, "Optimisation de la base de données en cours, merci de patienter…"],
    [40000, "Encore quelques instants… Ne fermez pas l'application."]
  ];
  msgs.forEach(function(m) {
    setTimeout(function() {
      var el = document.getElementById("msg");
      el.style.opacity = 0;
      setTimeout(function() { el.textContent = m[1]; el.style.opacity = 1; }, 300);
    }, m[0]);
  });
</script>
</body></html>`)}`

/**
 * Create the main application window.
 * Shows a splash screen immediately, then navigates to Next.js once ready.
 */
function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'MyOsteoFlow',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 16 },
    autoHideMenuBar: true,
    show: false,
  })

  // Show splash screen instantly
  mainWindow.loadURL(SPLASH_HTML)
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Allow localhost URLs (app routes, API routes, PDF preview)
    // and blob: URLs generated by URL.createObjectURL in the renderer.
    if (url.startsWith('http://localhost') || (trial && url.startsWith('http://127.0.0.1:3466/')) || url.startsWith('blob:')) {
      return { action: 'allow' }
    }
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (isDev) {
    mainWindow.webContents.openDevTools()
  }

  // Cmd+Option+I (macOS) / Ctrl+Shift+I (Windows) pour ouvrir les DevTools en production
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    const toggle =
      (process.platform === 'darwin' && input.meta && input.alt && input.key === 'i') ||
      (process.platform !== 'darwin' && input.control && input.shift && input.key === 'I')
    if (toggle) mainWindow?.webContents.toggleDevTools()
  })

  // Menu contextuel natif (clic droit) : Couper / Copier / Coller / Tout sélectionner.
  // Sans ce gestionnaire, Electron n'affiche aucun menu au clic droit, ce qui oblige
  // les utilisateurs à passer par les raccourcis clavier (Cmd/Ctrl+V) pour coller.
  mainWindow.webContents.on('context-menu', (_event, params) => {
    const items: Electron.MenuItemConstructorOptions[] = []

    if (params.isEditable) {
      items.push(
        { role: 'cut', label: 'Couper', enabled: params.editFlags.canCut },
        { role: 'copy', label: 'Copier', enabled: params.editFlags.canCopy },
        { role: 'paste', label: 'Coller', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', label: 'Tout sélectionner', enabled: params.editFlags.canSelectAll },
      )
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      items.push({ role: 'copy', label: 'Copier' })
    }

    if (items.length === 0) return

    const menu = Menu.buildFromTemplate(items)
    menu.popup({ window: mainWindow ?? undefined })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

/**
 * Navigate the main window to the Next.js app once the server is ready.
 * Retries on failure (e.g. server not fully ready yet).
 */
function loadApp(retries = 10): void {
  if (!mainWindow) return

  const url = `http://${localHost}:${PORT}`
  mainWindow.loadURL(url)

  // Retry on load failure (server might not be fully ready)
  mainWindow.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
    if (retries > 0) {
      console.log(`[Electron] Page load failed (${errorDescription}), retrying... (${retries} left)`)
      setTimeout(() => loadApp(retries - 1), 1500)
    } else {
      console.error(`[Electron] Failed to load app after retries: ${errorDescription} (code ${errorCode})`)
      // Don't leave the user stuck on the splash screen forever.
      if (!mainWindow) return
      dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: 'MyOsteoFlow — Problème de chargement',
        message: 'L\'application met plus de temps que prévu à démarrer.',
        detail: `Détail technique : ${errorDescription} (code ${errorCode})\n\n` +
          'Cela peut arriver après une mise à jour ou si votre antivirus analyse l\'application.',
        buttons: ['Réessayer', 'Quitter'],
        defaultId: 0,
      }).then(({ response }) => {
        if (response === 0) {
          loadApp(10)
        } else {
          app.quit()
        }
      })
    }
  })
}

/**
 * Auto-updater: checks GitHub Releases for new versions.
 * Only runs in production (packaged app).
 *
 * Sends IPC events to the renderer so the React app can display
 * in-app update notifications (banner, progress, restart button).
 */
async function setupAutoUpdater(): Promise<void> {
  if (isDev) return

  try {
    const { autoUpdater } = await import('electron-updater')

    // Silent background download — no interruption during work
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    autoUpdater.on('update-available', (info) => {
      console.log(`[Updater] Update available: v${info.version} — downloading silently...`)
      mainWindow?.webContents.send('update-available', info.version)
    })

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.round(progress.percent)
      console.log(`[Updater] Download progress: ${percent}%`)
      mainWindow?.webContents.send('update-progress', percent)
    })

    autoUpdater.on('update-downloaded', (info) => {
      console.log(`[Updater] Update v${info.version} downloaded — ready to install`)
      mainWindow?.webContents.send('update-downloaded', info.version)
    })

    autoUpdater.on('error', (error) => {
      console.error('[Updater] Error:', error.message)
      // Without this, a failed download leaves the renderer's banner stuck
      // on "téléchargement en cours" forever — surface the failure so the
      // UI can reset (a retry happens automatically on the next check).
      mainWindow?.webContents.send('update-error', error.message)
    })

    // Listen for restart request from the renderer.
    // quitAndInstall(isSilent=true, isForceRunAfter=true): install without
    // showing the NSIS wizard, then relaunch the app automatically so the
    // user sees it come back instead of wondering if it crashed.
    ipcMain.on('install-update', () => {
      console.log('[Updater] Install requested by user — quitting and installing...')
      autoUpdater.quitAndInstall(true, true)
    })

    // Check for updates 5s after launch, then every 15 minutes.
    // Cheap to check often: the manifest is served from GitHub Releases,
    // not our own infrastructure.
    setTimeout(() => autoUpdater.checkForUpdates(), 5000)
    setInterval(() => autoUpdater.checkForUpdates(), 15 * 60 * 1000)
  } catch (error) {
    console.error('[Updater] Failed to initialize:', error)
  }
}

/**
 * Application lifecycle.
 */
// When a second instance is launched, focus the existing window instead.
// If the window was closed but the process is still alive, recreate it.
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  } else {
    createWindow()
    loadApp()
  }
})

app.whenReady().then(async () => {
  console.log('[Electron] Starting MyOsteoFlow...')

  // Expose le chemin userData au serveur Next.js pour le cache Whisper
  process.env.ELECTRON_USER_DATA_PATH = app.getPath('userData')

  // Allow media (microphone) and fullscreen permissions.
  // setPermissionRequestHandler: called when the page explicitly requests permission.
  // setPermissionCheckHandler: called when the page checks whether permission is already granted.
  // Both must return true for webkitSpeechRecognition and iframe fullscreen (Vimeo) to work.
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'fullscreen')
  })
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media' || permission === 'fullscreen'
  })

  // Show window with splash screen immediately — no waiting
  createWindow()

  // In production, pick a free port up-front so a zombie process or another
  // app on 3456 can't block the launch.
  if (!isDev) {
    try {
      PORT = await findFreePort(BASE_PORT)
      if (PORT !== BASE_PORT) {
        console.log(`[Electron] Port ${BASE_PORT} occupied — using ${PORT} instead`)
      }
    } catch (error) {
      console.error('[Electron] No free port found:', error)
    }
  }

  try {
    await startNextServer()
  } catch (error: any) {
    if (isDev && error?.code === 'EADDRINUSE') {
      console.log('[Electron] Port', PORT, 'already in use — connecting to existing dev server')
    } else {
      console.error('[Electron] Failed to start:', error)
      // Never exit silently: tell the user what happened and what to try.
      dialog.showErrorBox(
        'MyOsteoFlow — Erreur de démarrage',
        `L'application n'a pas pu démarrer.\n\n` +
        `Détail technique : ${error?.message || error}\n\n` +
        `Suggestions :\n` +
        `• Redémarrez votre ordinateur puis relancez MyOsteoFlow\n` +
        `• Vérifiez que votre antivirus ne bloque pas l'application\n` +
        `• Si le problème persiste, réinstallez la dernière version depuis le site`
      )
      app.quit()
      return
    }
  }

  loadApp() // Navigate from splash to the real app
  startCronJobs(PORT)
  setupAutoUpdater()

  console.log('[Electron] MyOsteoFlow ready!')

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  console.log('[Electron] Shutting down...')
  stopCronJobs()
  if (nextServer) {
    // Destroy all open connections so the server shuts down immediately
    // instead of waiting for keep-alive timeouts.
    nextServer.closeAllConnections?.()
    nextServer.close()
  }
})