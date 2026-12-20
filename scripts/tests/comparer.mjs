// Halo - comparaison Chrome / Halo (lancé par 09-comparer.ps1) :
//   node comparer.mjs <port Chrome> <port Halo> <dossier de sortie> <site1> <site2> ...
// Charge chaque site en même temps dans les deux navigateurs (profils neufs, cache vidé),
// mesure le temps de chargement, les requêtes, les Mo et les pubs / traqueurs,
// affiche un chrono sur chaque page (pour filmer), puis fabrique une image de résultats (format TikTok).
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const [PORT_C, PORT_H, OUT, ...SITES] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function onglet(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  let t = list.find(x => x.type === "page");
  if (!t) t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(), ecoute = new Set();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    else if (m.method) for (const f of ecoute) f(m);
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  return { send, ecoute, port, close: () => ws.close() };
}

// charge un site et mesure ; « nom » est affiché dans le chrono sur la page
async function mesure(tab, url, nom) {
  await tab.send("Network.clearBrowserCache");
  await tab.send("Network.clearBrowserCookies");
  await tab.send("Page.navigate", { url: "about:blank" }); await sleep(500);
  const req = new Map(); let fini = null, debut = 0;
  const f = m => {
    const p = m.params;
    if (m.method === "Network.requestWillBeSent") req.set(p.requestId, { host: hote(p.request.url), octets: 0, bloque: false });
    else if (m.method === "Network.loadingFinished" && req.has(p.requestId)) req.get(p.requestId).octets = p.encodedDataLength;
    else if (m.method === "Network.loadingFailed" && req.has(p.requestId))
      req.get(p.requestId).bloque = !!p.blockedReason || /BLOCKED_BY_CLIENT|ERR_BLOCKED/.test(p.errorText || "");
    else if (m.method === "Page.loadEventFired" && !fini) fini = Date.now() - debut;
  };
  tab.ecoute.add(f);
  debut = Date.now();
  await tab.send("Page.navigate", { url });
  while (!fini && Date.now() - debut < 30000) await sleep(100);
  const temps = fini || 30000;
  await sleep(4000);   // pubs et traqueurs qui arrivent après le chargement
  tab.ecoute.delete(f);
  const r = [...req.values()];
  const res = { temps, requetes: r.filter(x => !x.bloque).length, octets: r.reduce((s, x) => s + x.octets, 0),
                bloques: r.filter(x => x.bloque).length, hotesBloques: [...new Set(r.filter(x => x.bloque).map(x => x.host))], hotes: r.map(x => x.host) };
  // chrono sur la page, pour la vidéo
  const badge = `(() => { const d = document.createElement("div");
    d.style.cssText = "position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);padding:10px 22px;border-radius:999px;font:700 22px Segoe UI,system-ui;color:#fff;background:${nom === "Halo" ? "linear-gradient(135deg,#7c5cff,#00e5ff)" : "#5f6368"};box-shadow:0 8px 30px rgba(0,0,0,.4)";
    d.textContent = "${nom} : ${(temps / 1000).toFixed(1).replace(".", ",")} s · ${(res.octets / 1e6).toFixed(1).replace(".", ",")} Mo";
    document.documentElement.appendChild(d); })()`;
  await tab.send("Runtime.evaluate", { expression: badge });
  return res;
}
const hote = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

const chrome = await onglet(PORT_C), halo = await onglet(PORT_H);
const lignes = [];
for (const url of SITES) {
  const [c, h] = await Promise.all([mesure(chrome, url, "Chrome"), mesure(halo, url, "Halo")]);
  // pubs et traqueurs chargés par Chrome = ses requêtes vers les serveurs que Halo a bloqués sur ce site
  const pubsChrome = c.hotes.filter(x => h.hotesBloques.includes(x)).length;
  const l = { site: hote(url), chrome: { ...c, pubs: pubsChrome }, halo: h };
  delete l.chrome.hotes; delete l.halo.hotes;
  lignes.push(l);
  console.log(`${l.site} : Chrome ${(c.temps / 1000).toFixed(1)} s, ${c.requetes} requêtes, ${(c.octets / 1e6).toFixed(1)} Mo, ${pubsChrome} pubs/traqueurs`
    + ` | Halo ${(h.temps / 1000).toFixed(1)} s, ${h.requetes} requêtes, ${(h.octets / 1e6).toFixed(1)} Mo, ${h.bloques} bloqués`);
  await sleep(3000);   // le temps de filmer le chrono
}
writeFileSync(join(OUT, "resultats.json"), JSON.stringify(lignes, null, 2));

// ---------- image des résultats (1080 x 1920, format TikTok / Reels) ----------
const nf = n => n.toLocaleString("fr-CH");
const mo = o => (o / 1e6).toFixed(1).replace(".", ",");
const s = ms => (ms / 1000).toFixed(1).replace(".", ",");
const tot = k => lignes.reduce((a, l) => a + l[k.split(".")[0]][k.split(".")[1]], 0);
const gainMo = tot("chrome.octets") - tot("halo.octets"), gainT = tot("chrome.temps") - tot("halo.temps");
const pct = (a, b) => a > 0 ? Math.round((a - b) / a * 100) : 0;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>
*{box-sizing:border-box;margin:0}body{width:1080px;height:1920px;background:#0d0b1e;color:#f4f2ff;font-family:"Segoe UI Variable Display","Segoe UI",system-ui;padding:110px 70px;position:relative;overflow:hidden}
.b{position:absolute;width:900px;height:900px;border-radius:50%;filter:blur(140px);opacity:.35}.b1{background:#7c5cff;top:-350px;left:-300px}.b2{background:#00e5ff;bottom:-450px;right:-350px;opacity:.22}
h1{font-size:84px;line-height:1.05;text-align:center;position:relative}h1 span{background:linear-gradient(120deg,#7c5cff,#00e5ff);-webkit-background-clip:text;color:transparent}
.sous{text-align:center;color:rgba(244,242,255,.65);font-size:32px;margin:22px 0 60px;position:relative}
.gros{display:flex;gap:26px;margin-bottom:50px;position:relative}.gros div{flex:1;padding:34px 20px;border-radius:32px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);text-align:center}
.gros b{display:block;font-size:76px;background:linear-gradient(120deg,#7c5cff,#00e5ff);-webkit-background-clip:text;color:transparent}.gros span{font-size:27px;color:rgba(244,242,255,.7)}
.site{position:relative;padding:28px 34px;border-radius:28px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);margin-bottom:20px}
.site h2{font-size:36px;margin-bottom:16px}.row{display:grid;grid-template-columns:150px 1fr 1fr 1fr;gap:10px;font-size:29px;padding:6px 0;align-items:center}
.row.t{font-size:22px;color:rgba(244,242,255,.55)}.n{font-weight:700}.h .n{color:#00e5ff}.c .n{color:#c9c9d1}
.pied{position:absolute;bottom:90px;left:0;right:0;text-align:center;font-size:34px;color:rgba(244,242,255,.75)}.pied b{color:#fff}
</style></head><body><div class="b b1"></div><div class="b b2"></div>
<h1>Chrome <span>vs</span> Halo</h1><p class="sous">Mêmes sites, même PC, même connexion · cache vidé</p>
<div class="gros"><div><b>${pct(tot("chrome.octets"), tot("halo.octets"))} %</b><span>de données en moins<br>(${mo(gainMo)} Mo)</span></div>
<div><b>${nf(tot("halo.bloques"))}</b><span>pubs et traqueurs<br>bloqués</span></div>
${gainT > 500 ? `<div><b>−${s(gainT)} s</b><span>de chargement<br>en moins</span></div>`
  : `<div><b>${pct(tot("chrome.requetes"), tot("halo.requetes"))} %</b><span>de requêtes<br>en moins</span></div>`}</div>
${lignes.slice(0, 6).map(l => `<div class="site"><h2>${esc(l.site)}</h2>
<div class="row t"><span></span><span>Temps</span><span>Données</span><span>Pubs / traqueurs</span></div>
<div class="row c"><span>Chrome</span><span class="n">${s(l.chrome.temps)} s</span><span class="n">${mo(l.chrome.octets)} Mo</span><span class="n">${nf(l.chrome.pubs)} chargés</span></div>
<div class="row h"><span>Halo</span><span class="n">${s(l.halo.temps)} s</span><span class="n">${mo(l.halo.octets)} Mo</span><span class="n">${nf(l.halo.bloques)} bloqués</span></div></div>`).join("")}
<p class="pied"><b>Halo</b> · gratuit pour Windows · halobrowser.github.io</p></body></html>`;
writeFileSync(join(OUT, "resultats.html"), html);

// photo de la carte, dans Halo (onglet neuf, taille 1080 x 1920)
const t = await (await fetch(`http://127.0.0.1:${PORT_H}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let i = 0; const p = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (p.has(m.id)) { p.get(m.id)(m.result); p.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const k = ++i; p.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
await send("Page.enable");
await send("Page.navigate", { url: "file:///" + join(OUT, "resultats.html").replace(/\\/g, "/") }); await sleep(2500);
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(join(OUT, "resultats.png"), Buffer.from(shot.data, "base64"));
ws.close(); chrome.close(); halo.close();
console.log("IMAGE|" + join(OUT, "resultats.png"));
process.exit(0);
