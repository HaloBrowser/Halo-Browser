// Halo - YouTube ouvert comme toute première page au démarrage (lien depuis Discord, onglet rouvert…) :
// la protection doit déjà être là. node yt-demarrage.mjs <port>  -> ligne RESULTAT lue par 08-tester.ps1
const B = `http://127.0.0.1:${process.argv[2]}`; const sleep = ms => new Promise(r => setTimeout(r, ms));
const NAME = process.argv[3] || "YouTube : 1re page au démarrage";
let t = null;
for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`${B}/json/list`)).json()).find(x => x.type === "page" && /youtube\.com\/watch/.test(x.url)); } catch {} if (!t) await sleep(500); }
if (!t) { console.log(`RESULTAT|${NAME}|ECHEC|onglet YouTube introuvable`); process.exit(0); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const p = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (p.has(m.id)) { p.get(m.id)(m.result); p.delete(m.id); } };
const ev = x => new Promise(r => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: "Runtime.evaluate", params: { expression: x, returnByValue: true } })); }).then(r => r?.result?.value);
let pire = null, dernier = null;
for (let i = 0; i < 8; i++) {
  await sleep(1000);
  const s = await ev(`(() => { const pl = document.querySelector('#movie_player'); let pr = null; try { pr = pl && pl.getPlayerResponse(); } catch (e) {}
    const ip = window.ytInitialPlayerResponse;
    return { encart: [...document.querySelectorAll('#player-ads, ytd-ad-slot-renderer, ytd-companion-slot-renderer')].filter(e => e.getBoundingClientRect().height > 5).length, halo: !!(Object.getOwnPropertyDescriptor(window, 'ytInitialPlayerResponse') || {}).get, pub: !!pl && pl.classList.contains('ad-showing'),
      prog: ['adPlacements','adSlots'].filter(k => (pr && pr[k]) || (ip && ip[k])).join(',') } })()`);
  dernier = s || dernier;
  if (s && (!pire || !s.halo || s.pub || s.prog)) pire = s;
}
const ok = pire && pire.halo && !pire.pub && !pire.prog && !dernier.encart;
console.log(`RESULTAT|${NAME}|${ok ? "OK" : "ECHEC"}|protection=${pire && pire.halo} pub=${pire && pire.pub} pubsProgrammées=${(pire && pire.prog) || "aucune"} encarts=${dernier && dernier.encart}`);
process.exit(0);
