// Halo - test : cliquer sur des boutons animés ne fait pas planter la page (lancé par 08-tester.ps1).
// Halo 1.0.0 à 1.0.11 était compilé avec les contrôles « développeur » de Chromium (DCHECK) : la page se
// fermait (« Aïe aïe aïe », STATUS_BREAKPOINT). Voir dcheck_always_on dans config\args.gn.
// Usage : node crash-bouton.mjs <port>
const port = process.argv[2] || 9340, sleep = ms => new Promise(r => setTimeout(r, ms));
const PAGE = `<!DOCTYPE html><meta charset="utf-8"><style>
button{font-size:30px;padding:20px;color:#fff;background:#06c;transition:box-shadow .2s;box-shadow:0 0 0 2px color-mix(in srgb, currentColor 40%, transparent)}
button.on{box-shadow:0 0 0 12px color-mix(in srgb, currentColor 80%, transparent)}
</style><button id="b" onclick="this.classList.toggle('on');window.n=(window.n||0)+1">Voir mon panier</button>`;
const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
await sleep(800);
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0, crash = false; const att = {};
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === "Inspector.targetCrashed") crash = true; if (att[d.id]) att[d.id](d); };
const c = (method, params = {}) => Promise.race([new Promise(r => { const i = ++id; att[i] = r; ws.send(JSON.stringify({ id: i, method, params })); }), sleep(3000)]);
await c("Inspector.enable");
await c("Runtime.evaluate", { expression: `document.open();document.write(${JSON.stringify(PAGE)});document.close()` });
await c("Page.captureScreenshot");
for (let i = 0; i < 4 && !crash; i++) {
  await c("Runtime.evaluate", { expression: "document.getElementById('b').click()" });
  await c("Page.captureScreenshot"); await sleep(300);
}
const n = (await c("Runtime.evaluate", { expression: "window.n", returnByValue: true }))?.result?.result?.value;
console.log(`RESULTAT|Clic sur un bouton animé|${!crash && n === 4 ? "OK" : "ECHEC"}|${crash ? "la page a planté (Aïe aïe aïe)" : n + " clics, page toujours vivante"}`);
process.exit(0);
