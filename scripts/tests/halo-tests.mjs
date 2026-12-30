// Halo - tests dans le navigateur (via le port de débogage) : node halo-tests.mjs <port> <version attendue>
// Chaque test affiche une ligne "RESULTAT|<nom>|OK ou ECHEC|<détail>" lue par 08-tester.ps1.
const PORT = process.argv[2] || "9340";
const VERSION = process.argv[3] || "";
const B = `http://127.0.0.1:${PORT}`;
const CORE = "miefahhbeccjbcphkajpnohlhmecagdm";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// info = true : résultat à regarder, mais qui ne bloque pas la release (dépend du PC de test)
function result(name, ok, detail = "", info = false) {
  console.log(`RESULTAT|${name}|${ok ? "OK" : info ? "INFO" : "ECHEC"}|${String(detail).replace(/\s+/g, " ").slice(0, 300)}`);
}

async function open(url = "about:blank") {
  const t = await (await fetch(`${B}/json/new?${url}`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async x => {
    const m = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text);
    return m.result?.result?.value;
  };
  const go = async (u, wait = 4000) => { await send("Page.navigate", { url: u }); await sleep(wait); };
  await send("Page.enable");
  return { send, ev, go, id: t.id, close: () => fetch(`${B}/json/close/${t.id}`) };
}

// un test bloqué (Halo planté, page qui ne répond plus) échoue au bout de 2 minutes
async function run(name, fn) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("bloqué plus de 2 minutes (Halo a peut-être planté)")), 120000); });
  try { await Promise.race([fn(), timeout]); }
  catch (e) {
    const alive = await fetch(`${B}/json/version`).then(() => true, () => false);
    result(name, false, (alive ? "" : "HALO A PLANTÉ — ") + "erreur du test : " + e.message);
    if (!alive) { console.log("RESULTAT|Halo toujours ouvert|ECHEC|Halo s'est fermé pendant le test « " + name + " »"); process.exit(0); }
  } finally { clearTimeout(timer); }
}

// ---------- 1. Accueil Halo et alerte de mise à jour ----------
await run("Accueil Halo", async () => {
  const p = await open("chrome://newtab/"); await sleep(4000);
  const r = await p.ev(`({ url: location.href, clock: !!document.getElementById("clock")?.textContent, sites: document.querySelectorAll("#sites .tile").length })`);
  result("Accueil Halo", r.url.includes(CORE) && r.clock && r.sites > 0, `${r.sites} sites affichés`);
  await p.close();
});
await run("Version et mises à jour", async () => {
  const p = await open(`chrome-extension://${CORE}/panel.html`); await sleep(2500);
  await p.ev(`document.getElementById("updNow").click()`); await sleep(3000);
  const r = await p.ev(`({ ver: document.getElementById("ver").textContent, status: document.getElementById("updStatus").textContent })`);
  const okVer = !VERSION || r.ver === "Halo " + VERSION;
  result("Version et mises à jour", okVer && /à jour|disponible/.test(r.status), `${r.ver} — ${r.status}`);
  await p.close();
});

// ---------- Pages des Paramètres (un réglage par défaut incohérent peut les faire planter) ----------
await run("Pages des Paramètres", async () => {
  const pages = ["", "privacy", "security", "cookies", "content/notifications", "content/location", "adPrivacy", "appearance", "onStartup"];
  const p = await open();
  for (const pg of pages) await p.go("chrome://settings/" + pg, 2000);
  const alive = await fetch(`${B}/json/version`).then(() => true, () => false);
  result("Pages des Paramètres", alive, alive ? pages.length + " pages ouvertes sans plantage" : "Halo a planté");
  await p.close();
});

// ---------- 2. YouTube : pas de pub, la vidéo se lit ----------
const YT_STATE = `(() => { const p = document.querySelector('#movie_player'); let r = null; try { r = p && p.getPlayerResponse ? p.getPlayerResponse() : null; } catch (e) {}
  const v = document.querySelector('video.html5-main-video');
  return { url: location.pathname + location.search, ad: !!p && p.classList.contains('ad-showing'), adPl: (r ? (r.adPlacements || []).length + (r.adSlots || []).length : 0) +
      (window.ytInitialPlayerResponse ? (window.ytInitialPlayerResponse.adPlacements || []).length + (window.ytInitialPlayerResponse.adSlots || []).length + [...document.querySelectorAll('#player-ads, ytd-ad-slot-renderer, ytd-companion-slot-renderer')].filter(e => e.getBoundingClientRect().height > 5).length : 0),
    t: v ? v.currentTime : 0, paused: v ? v.paused : null, halo: !!(Object.getOwnPropertyDescriptor(window, 'ytInitialPlayerResponse') || {}).get,
    enforce: !!document.querySelector('ytd-enforcement-message-view-model') }; })()`;
async function refuseConsent(p) {
  for (let i = 0; i < 3; i++) {
    const r = await p.ev(`(() => { const b = [...document.querySelectorAll('button, [role=button]')].find(b => /tout refuser|reject all/i.test((b.innerText || b.getAttribute('aria-label') || '').trim()));
      if (!b) return false; b.click(); return true; })()`).catch(() => false);
    if (r) { await sleep(4000); return true; }
    await sleep(1500);
  }
  return false;
}
await run("YouTube", async () => {
  const p = await open();
  // vidéo qui a des pubs même sans compte (vue chez l'utilisateur le 2026-12-20)
  const VID = "https://www.youtube.com/watch?v=TDuD9PG2N50";
  await p.go(VID, 6000);
  // la fenêtre cookies de YouTube met la vidéo en pause tant qu'on n'a pas choisi : on refuse, puis on recharge
  if (await refuseConsent(p)) await p.go(VID, 7000);
  await p.send("Page.bringToFront");
  let a = await p.ev(YT_STATE);
  let note = "";
  if (a.paused && a.t < 0.5) {   // lecture automatique pas encore partie : on appuie sur Lecture comme un utilisateur
    await p.ev(`document.querySelector('#movie_player')?.playVideo?.()`); await sleep(1500);
    a = await p.ev(YT_STATE); note = " (lancée à la main)";
  }
  // lecture : au moins 3 s de vidéo lues en 15 s maximum (la page peut mettre un peu à démarrer)
  let b = a;
  for (let i = 0; i < 15 && !(b.t > a.t + 3 && !b.paused); i++) { await sleep(1000); b = await p.ev(YT_STATE); if (b.ad) break; }
  const plays = b.t > a.t + 3 && !b.paused;
  result("YouTube : vidéo sans pub", !a.ad && !b.ad && a.adPl === 0 && b.halo && !b.enforce && plays,
    `pub=${a.ad || b.ad} pubsProgrammées=${a.adPl} lecture ${a.t.toFixed(1)}→${b.t.toFixed(1)} s${note}, protection=${b.halo}, antiAdblock=${b.enforce}`);
  // enchaînement de vidéos en cliquant (navigation interne de YouTube)
  const bad = [];
  for (let h = 0; h < 5; h++) {
    await p.ev(`(() => { const as = [...document.querySelectorAll('#secondary a[href^="/watch"], #related a[href^="/watch"]')].filter(a => a.getBoundingClientRect().height > 30);
      const a = as[Math.floor(Math.random() * Math.min(5, as.length))]; if (a) a.click(); })()`);
    await sleep(7000);
    const s = await p.ev(YT_STATE);
    if (s.ad || s.adPl || s.enforce || s.paused) bad.push(`${s.url.slice(0, 20)} pub=${s.ad} programmées=${s.adPl} pause=${s.paused}`);
  }
  result("YouTube : 5 vidéos enchaînées", bad.length === 0, bad.join(" ; ") || "aucune pub, lecture OK");
  await p.close();
});

// ---------- Faux emplacements de pub : YouTube en pose pour repérer les bloqueurs ; ils doivent rester visibles, comme dans Brave ----------
await run("YouTube : faux emplacements visibles", async () => {
  const p = await open();
  await p.go("https://www.youtube.com/watch?v=kJQP7kiw5Fk", 7000);
  const caches = await p.ev(`(async () => {
    const box = document.body.appendChild(document.createElement("div"));
    const els = ["ytd-ad-slot-renderer", "ytd-in-feed-ad-layout-renderer", "ytd-companion-slot-renderer", "ytd-merch-shelf-renderer", "ytd-banner-promo-renderer",
      "ytd-promoted-sparkles-web-renderer", "ytd-player-legacy-desktop-watch-ads-renderer", "#player-ads", ".video-ads"].map(q => {
      const e = document.createElement(/^[#.]/.test(q) ? "div" : q); if (q[0] === "#") e.id = q.slice(1); if (q[0] === ".") e.className = q.slice(1);
      e.textContent = "x"; box.appendChild(e); return [q, e]; });
    await new Promise(r => setTimeout(r, 2000));
    const n = els.filter(([, e]) => getComputedStyle(e).display === "none").map(x => x[0]).join(", "); box.remove(); return n; })()`);
  result("YouTube : faux emplacements visibles", caches === "", caches ? "cachés : " + caches : "aucun caché");
  await p.close();
});

// ---------- Bouclier coupé puis remis sur YouTube : uBlock doit vraiment s'arrêter, puis revenir ----------
await run("YouTube : Bouclier coupé / remis", async () => {
  const VID = "https://www.youtube.com/watch?v=kJQP7kiw5Fk";
  const p = await open(), pop = await open();
  await pop.go("chrome-extension://imieocpgjlpfkejjgiopifjhndgfnhbd/halo-popup.html", 1500);
  await p.go(VID, 3000);
  const mode = async l => { await pop.ev(`chrome.runtime.sendMessage({ what: "setFilteringMode", hostname: "www.youtube.com", level: ${l} })`); await sleep(1000); await p.go(VID, 6000); return (await p.ev(YT_STATE)).halo; };
  const coupe = await mode(0), remis = await mode(2);
  result("YouTube : Bouclier coupé / remis", !coupe && remis, `uBlock présent : coupé=${coupe} remis=${remis}`);
  await p.close(); await pop.close();
});

// ---------- 3. Tests ajoutés par les nouvelles fonctions ----------
const extra = await import("./halo-tests-vie-privee.mjs").catch(e => (result("Chargement des tests vie privée", false, e.message), null));
if (extra) await extra.default({ open, result, run, sleep, B, CORE });
const marque = await import("./halo-tests-marque.mjs").catch(e => (result("Chargement des tests de marque", false, e.message), null));
if (marque) await marque.default({ open, result, run, sleep, B, CORE });

process.exit(0);
