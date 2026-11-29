/**
 * Page servie au téléphone après le scan du QR code (voir server.ts).
 *
 * Page autonome : aucune ressource externe (le téléphone n'a peut-être pas
 * internet, et la CSP l'interdit). Les photos sont réduites à 2560 px sur le
 * téléphone (lisibles, et bien plus rapides à envoyer), puis chiffrées avec la
 * clé lue dans le fragment de l'URL avant de partir vers l'ordinateur.
 */

import { NACL_BROWSER_SOURCE } from './nacl-source'

const STYLE = `
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f1f5f9;color:#0f172a;-webkit-text-size-adjust:100%}
main{max-width:480px;margin:0 auto;padding:24px 16px 40px}
.brand{font-weight:700;font-size:15px;color:#2563eb;margin:0 0 20px}
h1{font-size:22px;margin:0 0 8px}
p.lead{margin:0 0 24px;color:#475569;font-size:15px;line-height:1.45}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:16px;border-radius:14px;font-size:17px;font-weight:600;border:0;margin-bottom:12px;cursor:pointer}
.primary{background-color:#2563eb;color:#fff}
.secondary{background:#fff;color:#1e293b;border:1px solid #cbd5e1}
.btn[aria-disabled=true]{opacity:.5;pointer-events:none}
input[type=file]{display:none}
ul{list-style:none;padding:0;margin:20px 0 0}
li{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px}
li img{width:48px;height:48px;object-fit:cover;border-radius:8px;background:#e2e8f0;flex-shrink:0}
li .doc{width:48px;height:48px;border-radius:8px;background:#e2e8f0;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0}
li .name{flex:1;min-width:0;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
li .st{font-size:13px;font-weight:600;flex-shrink:0}
.ok{color:#16a34a}.ko{color:#dc2626}.wait{color:#64748b}
.note{margin-top:24px;font-size:13px;color:#64748b;line-height:1.5;background:#fff;border-radius:12px;padding:12px 14px;border:1px solid #e2e8f0}
.alert{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:12px;padding:14px;font-size:15px;line-height:1.45}
`

const SCRIPT = `
(function(){
  var MAX_EDGE = 2560;
  var list = document.getElementById('list');
  var alertBox = document.getElementById('alert');
  var buttons = document.querySelectorAll('.btn');

  function fail(msg){
    alertBox.textContent = msg; alertBox.hidden = false;
    for (var i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-disabled','true');
  }
  function b64urlToBytes(s){
    s = s.replace(/-/g,'+').replace(/_/g,'/'); while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var key = null;
  try { key = b64urlToBytes(location.hash.slice(1)); } catch (e) {}
  if (!key || key.length !== nacl.secretbox.keyLength) {
    fail("Lien incomplet : scannez de nouveau le QR code affiché sur l'ordinateur.");
    return;
  }
  var uploadUrl = location.pathname + '/upload';
  var counter = 0;

  function stamp(){
    var d = new Date(); function p(n){ return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + p(d.getMonth()+1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function baseName(name){ return (name || '').replace(/\\.[^.]*$/, ''); }
  function isGeneric(name){ return !name || /^(image|photo|img)([-_ ]?\\d*)?$/i.test(baseName(name)); }

  function loadImage(file){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(file); var img = new Image();
      img.onload = function(){ resolve({ img: img, url: url }); };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
  function toJpeg(img){
    var w = img.naturalWidth, h = img.naturalHeight, r = Math.min(1, MAX_EDGE / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function(resolve){ c.toBlob(resolve, 'image/jpeg', 0.85); });
  }

  async function prepare(file){
    counter++;
    var fallbackName = 'photo-' + stamp() + (counter > 1 ? '-' + counter : '');
    if (file.type === 'application/pdf') {
      return { blob: file, type: 'application/pdf', name: isGeneric(file.name) ? fallbackName + '.pdf' : file.name, preview: null };
    }
    var name = (isGeneric(file.name) ? fallbackName : baseName(file.name)) + '.jpg';
    try {
      var loaded = await loadImage(file);
      var jpeg = await toJpeg(loaded.img);
      if (jpeg && (jpeg.size < file.size || file.type !== 'image/jpeg')) {
        return { blob: jpeg, type: 'image/jpeg', name: name, preview: loaded.url };
      }
      return { blob: file, type: file.type || 'image/jpeg', name: name, preview: loaded.url };
    } catch (e) {
      // Format que le navigateur ne sait pas afficher : envoyé tel quel.
      return { blob: file, type: file.type || 'image/jpeg', name: file.name || name, preview: null };
    }
  }

  async function encrypt(prep){
    var data = new Uint8Array(await prep.blob.arrayBuffer());
    var meta = new TextEncoder().encode(JSON.stringify({ name: prep.name, type: prep.type }));
    var plain = new Uint8Array(4 + meta.length + data.length);
    new DataView(plain.buffer).setUint32(0, meta.length);
    plain.set(meta, 4); plain.set(data, 4 + meta.length);
    var nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
    var box = nacl.secretbox(plain, nonce, key);
    var out = new Uint8Array(nonce.length + box.length);
    out.set(nonce, 0); out.set(box, nonce.length);
    return out;
  }

  function addRow(){
    var li = document.createElement('li');
    var thumb = document.createElement('div'); thumb.className = 'doc'; thumb.textContent = '📄';
    var name = document.createElement('span'); name.className = 'name'; name.textContent = 'Préparation…';
    var st = document.createElement('span'); st.className = 'st wait'; st.textContent = '…';
    li.appendChild(thumb); li.appendChild(name); li.appendChild(st);
    list.insertBefore(li, list.firstChild);
    return {
      setPreview: function(url){ if (!url) return; var im = document.createElement('img'); im.src = url; im.alt = ''; li.replaceChild(im, thumb); thumb = im; },
      setName: function(t){ name.textContent = t; },
      setStatus: function(t, cls){ st.textContent = t; st.className = 'st ' + cls; }
    };
  }

  var queue = Promise.resolve();
  function handle(files){
    for (var i = 0; i < files.length; i++) (function(file){
      var row = addRow();
      queue = queue.then(async function(){
        try {
          var prep = await prepare(file);
          row.setPreview(prep.preview); row.setName(prep.name);
          if (prep.blob.size > 20 * 1024 * 1024) { row.setStatus('Trop lourd (20 Mo max)', 'ko'); return; }
          row.setStatus('Envoi…', 'wait');
          var body = await encrypt(prep);
          var res = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: body });
          if (res.ok) { row.setStatus('Envoyé ✓', 'ok'); return; }
          if (res.status === 410) { row.setStatus('Échec', 'ko'); fail("Ce QR code a expiré. Affichez-en un nouveau sur l'ordinateur."); return; }
          if (res.status === 429) { row.setStatus('Échec', 'ko'); fail("Nombre maximal d'envois atteint pour ce QR code. Affichez-en un nouveau sur l'ordinateur."); return; }
          row.setStatus('Échec', 'ko');
        } catch (e) {
          row.setStatus('Échec, réessayez', 'ko');
        }
      });
    })(files[i]);
  }

  ['camera', 'gallery'].forEach(function(id){
    var input = document.getElementById(id);
    input.addEventListener('change', function(){ if (input.files && input.files.length) handle(input.files); input.value = ''; });
  });
})();
`

export function renderPhonePage({ nonce, expired }: { nonce: string; expired: boolean }): string {
  const body = expired
    ? `<div class="alert">Ce QR code a expiré ou a été fermé sur l'ordinateur. Dans la séance, cliquez de nouveau sur « Depuis le téléphone » pour en afficher un nouveau.</div>`
    : `<h1>Envoyer des documents</h1>
  <p class="lead">Photographiez une radio, une IRM ou un compte rendu : il s'ajoute aux pièces jointes de la séance ouverte sur l'ordinateur.</p>
  <div id="alert" class="alert" hidden></div>
  <label class="btn primary" for="camera">📷 Prendre une photo</label>
  <input id="camera" type="file" accept="image/*" capture="environment">
  <label class="btn secondary" for="gallery">🖼️ Choisir dans la galerie</label>
  <input id="gallery" type="file" accept="image/*,application/pdf" multiple>
  <ul id="list"></ul>
  <div class="note">🔒 Les documents sont chiffrés sur ce téléphone et envoyés directement à votre ordinateur par le Wi-Fi du cabinet. Rien ne passe par internet. Ce lien ne fonctionne que quelques minutes.</div>`

  const scripts = expired
    ? ''
    : `<script nonce="${nonce}">${NACL_BROWSER_SOURCE}</script>
<script nonce="${nonce}">${SCRIPT}</script>`

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>MyOsteoflow · Envoi de documents</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<main>
  <p class="brand">MyOsteoflow</p>
  ${body}
</main>
${scripts}
</body>
</html>`
}
