// Change le thème Halo comme le fait Réglages Halo (utilisé par 08-tester.ps1) : node set-theme.mjs <port> <thème>
const [port, theme] = process.argv.slice(2);
const B = "http://127.0.0.1:" + port, CORE = "miefahhbeccjbcphkajpnohlhmecagdm";
const t = await (await fetch(`${B}/json/new?chrome-extension://${CORE}/panel.html`, { method: "PUT" })).json();
await new Promise(r => setTimeout(r, 2000));
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
await new Promise(r => { ws.onmessage = r; ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `chrome.storage.local.set({ theme: ${JSON.stringify(theme)} })`, awaitPromise: true } })); });
ws.close(); await fetch(`${B}/json/close/${t.id}`);
process.exit(0);
