/**
 * Page servie au téléphone pour remplir l'examen guidé « Examen neurologique
 * lombaire » (voir server.ts, session de type « examen-neuro »).
 *
 * Même principe que la page d'envoi de documents : page autonome, sans
 * ressource externe, sous CSP à nonce. L’examen est rempli sur le téléphone,
 * chiffré avec la clé du fragment de l'URL, puis envoyé à l’ordinateur par le
 * Wi-Fi du cabinet. MyOsteoflow le relit (normaliserExamen) et l'affiche dans
 * la boîte de dialogue de l’examen, où le praticien vérifie avant d'insérer.
 *
 * Le formulaire est construit à partir de la définition de
 * src/lib/examens/neuro-lombaire.ts : une seule source pour l’ordinateur et
 * le téléphone.
 */

import { NACL_BROWSER_SOURCE } from './nacl-source'
import { definitionPourTelephone } from '@/lib/examens/neuro-lombaire'

/** Type de contenu de l’examen envoyé par le téléphone. */
export const EXAMEN_NEURO_TYPE = 'application/vnd.osteoflow.examen-neuro+json'

const STYLE = `
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f1f5f9;color:#0f172a;-webkit-text-size-adjust:100%}
main{max-width:560px;margin:0 auto;padding:20px 14px 110px}
.brand{font-weight:700;font-size:15px;color:#2563eb;margin:0 0 14px}
h1{font-size:21px;margin:0 0 6px}
p.lead{margin:0 0 18px;color:#475569;font-size:14px;line-height:1.45}
h2{display:flex;justify-content:space-between;align-items:center;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#475569;margin:22px 0 8px}
.normal{font-size:13px;font-weight:600;color:#2563eb;background:none;border:0;padding:6px 0;text-transform:none;letter-spacing:0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden}
.row{padding:10px 12px;border-top:1px solid #f1f5f9}
.row:first-child{border-top:0}
.lab{font-size:14px;line-height:1.35;margin-bottom:8px}
.lab b{color:#2563eb;margin-right:6px}
.side{display:flex;align-items:center;gap:8px;margin-top:6px}
.side span.c{width:14px;font-size:12px;font-weight:700;color:#64748b}
.opts{display:flex;flex-wrap:wrap;gap:6px}
.opts button{min-width:40px;height:38px;padding:0 10px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:15px;font-weight:600}
.opts button.on{color:#fff;border-color:transparent}
.on.ok{background:#10b981}.on.mid{background:#f59e0b}.on.bad{background:#dc2626}.on.sel{background:#2563eb}
.angle{width:72px;height:38px;border:1px solid #cbd5e1;border-radius:10px;padding:0 8px;font-size:15px}
.hint{font-size:12px;color:#64748b;padding:8px 12px;line-height:1.4}
.alert{background:#dc2626;color:#fff;border-radius:12px;padding:12px 14px;font-size:15px;font-weight:600;line-height:1.4;margin:0 0 12px}
.alert.soft{background:#fef2f2;color:#991b1b;border:1px solid #fecaca;font-weight:500}
.bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #e2e8f0;padding:12px 14px calc(12px + env(safe-area-inset-bottom))}
.bar .inner{max-width:560px;margin:0 auto}
.send{width:100%;padding:15px;border-radius:14px;border:0;background:#2563eb;color:#fff;font-size:17px;font-weight:600}
.send[aria-disabled=true]{opacity:.5;pointer-events:none}
.status{text-align:center;font-size:13px;margin-top:6px;color:#64748b;min-height:16px}
.status.ok{color:#16a34a;font-weight:600}.status.ko{color:#dc2626;font-weight:600}
.note{margin-top:22px;font-size:13px;color:#64748b;line-height:1.5;background:#fff;border-radius:12px;padding:12px 14px;border:1px solid #e2e8f0}
`

const SCRIPT = `
(function(){
  var DEF = JSON.parse(document.getElementById('def').textContent);
  var TYPE = ${JSON.stringify(EXAMEN_NEURO_TYPE)};
  var e = JSON.parse(JSON.stringify(DEF.vide));
  var root = document.getElementById('form');
  var alertBox = document.getElementById('alert');
  var sendBtn = document.getElementById('send');
  var statusEl = document.getElementById('status');

  function b64urlToBytes(s){
    s = s.replace(/-/g,'+').replace(/_/g,'/'); while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var key = null;
  try { key = b64urlToBytes(location.hash.slice(1)); } catch (err) {}
  function bloquer(msg){
    alertBox.textContent = msg; alertBox.className = 'alert soft'; alertBox.hidden = false;
    sendBtn.setAttribute('aria-disabled','true');
  }
  if (!key || key.length !== nacl.secretbox.keyLength) {
    bloquer("Lien incomplet : scannez de nouveau le QR code affiché sur l’ordinateur.");
    return;
  }

  function el(tag, cls, text){ var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }

  var rafraichir = [];
  function maj(){ for (var i = 0; i < rafraichir.length; i++) rafraichir[i](); alerte(); statusEl.textContent = ''; statusEl.className = 'status'; }

  // Rangée de boutons exclusifs. get() lit la valeur, set(v) l'écrit ; un second appui désélectionne.
  function choix(options, get, set, ton){
    var box = el('div','opts');
    var boutons = options.map(function(o){
      var b = el('button', null, o.label); b.type = 'button';
      b.addEventListener('click', function(){ set(get() === o.v ? null : o.v); maj(); });
      box.appendChild(b); return b;
    });
    rafraichir.push(function(){
      var v = get();
      boutons.forEach(function(b, i){
        var o = options[i], on = v === o.v;
        b.className = on ? 'on ' + (ton ? ton(o.v) : 'sel') : '';
      });
    });
    return box;
  }
  function section(titre, toutNormal){
    var h = el('h2', null, titre);
    if (toutNormal) {
      var n = el('button','normal','Tout normal'); n.type = 'button';
      n.addEventListener('click', function(){ toutNormal(); maj(); });
      h.appendChild(n);
    }
    root.appendChild(h);
    var card = el('div','card'); root.appendChild(card); return card;
  }
  function ligne(card, libelle, racine){
    var r = el('div','row'); var l = el('div','lab');
    if (racine) l.appendChild(el('b', null, racine));
    l.appendChild(document.createTextNode(libelle));
    r.appendChild(l); card.appendChild(r); return r;
  }
  function parCote(row, obj, options, ton){
    ['D','G'].forEach(function(c){
      var s = el('div','side'); s.appendChild(el('span','c',c));
      s.appendChild(choix(options, function(){ return obj()[c]; }, function(v){ obj()[c] = v; }, ton));
      row.appendChild(s);
    });
  }
  var OUI_NON = [{v:true,label:'Oui'},{v:false,label:'Non'}];
  var PLUS_MOINS = [{v:true,label:'+'},{v:false,label:'−'}];

  // Topographie
  var topo = section('Topographie');
  ligne(topo, 'Côté douloureux').appendChild(choix(
    [{v:'D',label:'Droit'},{v:'G',label:'Gauche'},{v:'bilateral',label:'Bilatéral'}],
    function(){ return e.cote; }, function(v){ e.cote = v; }));
  ligne(topo, 'Trajet').appendChild(choix(
    [{v:'fesse-cuisse',label:'Fesse, cuisse'},{v:'sous-genou',label:'Sous le genou'},{v:'pied',label:'Jusqu’au pied'}],
    function(){ return e.trajet; }, function(v){ e.trajet = v; }));
  var terr = ligne(topo, 'Territoire de la douleur');
  var terrBox = el('div','opts'); terr.appendChild(terrBox);
  var terrBtns = DEF.racines.map(function(r){
    var b = el('button', null, r); b.type = 'button';
    b.addEventListener('click', function(){
      var i = e.territoire.indexOf(r);
      if (i >= 0) e.territoire.splice(i, 1); else e.territoire.push(r);
      maj();
    });
    terrBox.appendChild(b); return b;
  });
  rafraichir.push(function(){ terrBtns.forEach(function(b, i){ b.className = e.territoire.indexOf(DEF.racines[i]) >= 0 ? 'on sel' : ''; }); });

  // Drapeaux rouges
  var urg = section('Urgences le jour même si oui', function(){ DEF.urgence.forEach(function(d){ e.urgence[d.id] = false; }); });
  DEF.urgence.forEach(function(d){
    ligne(urg, d.libelle).appendChild(choix(OUI_NON, function(){ return e.urgence[d.id]; }, function(v){ e.urgence[d.id] = v; }, function(v){ return v ? 'bad' : 'ok'; }));
  });
  var avis = section('Avis médical rapide si oui', function(){ DEF.avis.forEach(function(d){ e.avis[d.id] = false; }); });
  DEF.avis.forEach(function(d){
    ligne(avis, d.libelle).appendChild(choix(OUI_NON, function(){ return e.avis[d.id]; }, function(v){ e.avis[d.id] = v; }, function(v){ return v ? 'mid' : 'ok'; }));
  });

  // Force
  var force = section('Force (0 à 5)', function(){ DEF.muscles.forEach(function(m){ e.force[m.id] = {D:5,G:5}; }); });
  DEF.muscles.forEach(function(m){
    parCote(ligne(force, m.libelle, m.racine), function(){ return e.force[m.id]; },
      [0,1,2,3,4,5].map(function(v){ return {v:v,label:String(v)}; }),
      function(v){ return v <= 3 ? 'bad' : v < 5 ? 'mid' : 'ok'; });
  });

  // Réflexes
  var refl = section('Réflexes et signes centraux', function(){
    DEF.reflexes.forEach(function(r){ e.reflexes[r.id] = {D:2,G:2}; });
    e.babinski = {D:false,G:false}; e.clonus = {D:false,G:false};
  });
  DEF.reflexes.forEach(function(r){
    parCote(ligne(refl, r.libelle, r.racines.join(', ')), function(){ return e.reflexes[r.id]; },
      [0,1,2,3,4].map(function(v){ return {v:v,label:String(v)}; }),
      function(v){ return v === 2 ? 'ok' : v === 4 ? 'bad' : 'mid'; });
  });
  parCote(ligne(refl, 'Babinski'), function(){ return e.babinski; }, PLUS_MOINS, function(v){ return v ? 'bad' : 'ok'; });
  parCote(ligne(refl, 'Clonus de cheville'), function(){ return e.clonus; }, PLUS_MOINS, function(v){ return v ? 'bad' : 'ok'; });
  refl.appendChild(el('div','hint','0 aboli, 1 diminué, 2 normal, 3 vif, 4 polycinétique.'));

  // Sensibilité
  var sens = section('Sensibilité au tact', function(){ DEF.zones.forEach(function(z){ e.sensibilite[z.id] = {D:'N',G:'N'}; }); });
  DEF.zones.forEach(function(z){
    parCote(ligne(sens, z.libelle, z.racine || 'S3-S5'), function(){ return e.sensibilite[z.id]; },
      [{v:'N',label:'N'},{v:'diminuee',label:'↓'},{v:'absente',label:'0'},{v:'augmentee',label:'↑'}],
      function(v){ return v === 'N' ? 'ok' : v === 'absente' ? 'bad' : 'mid'; });
  });

  // Tests neurodynamiques
  var tests = section('Tests neurodynamiques');
  DEF.tests.forEach(function(t){
    var row = ligne(tests, t.libelle, t.racines.length > 2 ? 'L2-L4' : t.racines.join(', '));
    ['D','G'].forEach(function(c){
      var s = el('div','side'); s.appendChild(el('span','c',c));
      s.appendChild(choix(PLUS_MOINS, function(){ return e.tests[t.id][c].positif; }, function(v){ e.tests[t.id][c].positif = v; }, function(v){ return v ? 'mid' : 'ok'; }));
      if (t.angle) {
        var a = el('input','angle'); a.type = 'number'; a.inputMode = 'numeric'; a.placeholder = 'angle'; a.min = '0'; a.max = '90';
        a.addEventListener('input', function(){ e.tests[t.id][c].angle = a.value; });
        rafraichir.push(function(){ a.hidden = e.tests[t.id][c].positif !== true; });
        s.appendChild(a);
      }
      row.appendChild(s);
    });
  });
  tests.appendChild(el('div','hint',"Positif seulement s’il reproduit la douleur habituelle et s’il est modifié par une sensibilisation à distance. Le Lasègue croisé se note sur la jambe saine levée."));

  function alerte(){
    var urgence = DEF.urgence.some(function(d){ return e.urgence[d.id] === true; });
    var central = e.babinski.D || e.babinski.G || e.clonus.D || e.clonus.G;
    if (urgence) { alertBox.textContent = 'Suspicion de syndrome de la queue de cheval : urgences le jour même.'; alertBox.className = 'alert'; alertBox.hidden = false; }
    else if (central) { alertBox.textContent = 'Babinski ou clonus : atteinte centrale, avis médical.'; alertBox.className = 'alert soft'; alertBox.hidden = false; }
    else alertBox.hidden = true;
  }

  function chiffrer(){
    var data = new TextEncoder().encode(JSON.stringify(e));
    var meta = new TextEncoder().encode(JSON.stringify({ name: 'examen.json', type: TYPE }));
    var plain = new Uint8Array(4 + meta.length + data.length);
    new DataView(plain.buffer).setUint32(0, meta.length);
    plain.set(meta, 4); plain.set(data, 4 + meta.length);
    var nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
    var box = nacl.secretbox(plain, nonce, key);
    var out = new Uint8Array(nonce.length + box.length);
    out.set(nonce, 0); out.set(box, nonce.length);
    return out;
  }

  sendBtn.addEventListener('click', async function(){
    sendBtn.setAttribute('aria-disabled','true');
    statusEl.textContent = 'Envoi…'; statusEl.className = 'status';
    try {
      var res = await fetch(location.pathname + '/upload', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: chiffrer() });
      if (res.ok) { statusEl.textContent = "Envoyé ✓ : vérifiez l’examen sur l’ordinateur."; statusEl.className = 'status ok'; }
      else if (res.status === 410) { bloquer("Ce QR code a expiré. Affichez-en un nouveau sur l’ordinateur : l’examen reste rempli ici, renvoyez-le ensuite."); statusEl.textContent = ''; return; }
      else if (res.status === 429) { statusEl.textContent = "Trop d’envois pour ce QR code : affichez-en un nouveau."; statusEl.className = 'status ko'; }
      else { statusEl.textContent = 'Échec, réessayez.'; statusEl.className = 'status ko'; }
    } catch (err) {
      statusEl.textContent = 'Échec : le téléphone est-il sur le Wi-Fi du cabinet ?'; statusEl.className = 'status ko';
    }
    sendBtn.removeAttribute('aria-disabled');
  });

  maj();
})();
`

export function renderNeuroPhonePage({ nonce, expired }: { nonce: string; expired: boolean }): string {
  if (expired) {
    return page(
      nonce,
      `<div class="alert soft">Ce QR code a expiré ou a été fermé sur l’ordinateur. Dans l’examen neurologique, cliquez de nouveau sur « Remplir sur le téléphone ».</div>`,
      ''
    )
  }
  // « < » échappé : la définition ne peut pas refermer la balise <script>.
  const def = JSON.stringify(definitionPourTelephone()).replace(/</g, '\\u003c')
  const body = `<h1>Examen neurologique lombaire</h1>
  <p class="lead">Remplissez ce que vous testez, puis envoyez : l’examen s’affiche sur l’ordinateur, où vous le relisez avant de l’insérer dans la séance.</p>
  <div id="alert" class="alert" hidden></div>
  <div id="form"></div>
  <div class="note">🔒 L’examen est chiffré sur ce téléphone et envoyé directement à votre ordinateur par le Wi-Fi du cabinet. Rien ne passe par internet, rien n’est gardé sur le téléphone. Ce lien ne fonctionne que quelques minutes.</div>
  <div class="bar"><div class="inner"><button id="send" class="send" type="button">Envoyer à l’ordinateur</button><div id="status" class="status"></div></div></div>`
  const scripts = `<script nonce="${nonce}" id="def" type="application/json">${def}</script>
<script nonce="${nonce}">${NACL_BROWSER_SOURCE}</script>
<script nonce="${nonce}">${SCRIPT}</script>`
  return page(nonce, body, scripts)
}

function page(nonce: string, body: string, scripts: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>MyOsteoflow · Examen neurologique</title>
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
