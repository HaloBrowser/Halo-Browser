// Halo - test de la langue des pages de Halo (lancé par 08-tester.ps1, Halo lancé avec --lang=en-US ou fr)
// Usage : node langue.mjs <port> <fr|en>
// Vérifie : pages en anglais (ou en français), aucun mot français oublié en anglais, nom du bouclier.
const [port, lang] = [process.argv[2] || 9340, process.argv[3] || "en"];
const CORE = "miefahhbeccjbcphkajpnohlhmecagdm", SHIELD = "imieocpgjlpfkejjgiopifjhndgfnhbd";
const res = (nom, ok, detail) => console.log(`RESULTAT|${nom}|${ok === "INFO" ? "INFO" : ok ? "OK" : "ECHEC"}|${detail}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// mots qui trahissent du français oublié dans une page anglaise
const FRANCAIS = /\b(le|la|les|des|du|et|pour|avec|sans|dans|sur|une?|ton|tes|ta|mes|Réglages|Thème|Fond|Météo|Paramètres|bloqués|Rechercher|Suivant|Passer|Fermer|Bienvenue|Importer|Historique|Effacer|Navigation|Raccourcis)\b|[éèêàùç]/;

async function page(url) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result && r.result.result && r.result.result.value; };
  await sleep(2500);
  return { ev, close: async () => { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`); } };
}
// texte visible + infobulles + textes d'aide, sans le contenu choisi par l'utilisateur
const TEXTES = `(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const p = n.parentElement; if (!p || p.closest("script,style,#sites,#wallCredit,#notesTxt,#site,.nav b")) continue; const s = n.textContent.trim(); if (s) out.push(s); }
  for (const el of document.querySelectorAll("[title],[placeholder],[aria-label]")) for (const a of ["title","placeholder","aria-label"]) if (el.getAttribute(a)) out.push(el.getAttribute(a));
  out.push(document.title);
  return { lang: document.documentElement.lang, textes: out };
})()`;

const PAGES = [
  ["Accueil", `chrome-extension://${CORE}/home.html`, "Search the web or type a URL", "Rechercher sur le Web ou saisir une adresse"],
  ["Réglages", `chrome-extension://${CORE}/panel.html`, "Make Halo your default browser", "Définir Halo comme navigateur par défaut"],
  ["Bienvenue", `chrome-extension://${CORE}/bienvenue.html`, "Welcome to Halo", "Bienvenue dans Halo"],
  ["Bouclier", `chrome-extension://${SHIELD}/halo-popup.html`, "Blocker settings", "Réglages du bloqueur"],
];
for (const [nom, url, en, fr] of PAGES) {
  const p = await page(url);
  try {
    // menus de l'accueil ouverts : leurs textes comptent aussi
    if (nom === "Accueil") await p.ev(`document.getElementById("themes").classList.add("open"); document.getElementById("widgetsMenu").classList.add("open"); document.querySelectorAll("#widgetsMenu [data-w]").forEach(c=>{});`);
    const r = await p.ev(TEXTES);
    const tout = r.textes.join(" | ");
    const attendu = lang === "en" ? en : fr;
    if (lang === "en") {
      const restes = r.textes.filter(s => FRANCAIS.test(s));
      res(`Langue anglaise : ${nom}`, tout.includes(attendu) && r.lang === "en" && !restes.length,
        restes.length ? "français oublié : " + restes.slice(0, 6).join(" / ") : `« ${attendu} » trouvé, aucun mot français`);
    } else {
      res(`Langue française : ${nom}`, tout.includes(attendu) && r.lang === "fr", tout.includes(attendu) ? `« ${attendu} » trouvé` : "texte français absent : " + tout.slice(0, 200));
    }
    if (nom === "Bouclier") {
      const m = await p.ev(`chrome.runtime.getManifest().name`);
      const ok = m === (lang === "en" ? "Halo Shields" : "Boucliers Halo");
      res(`Nom du bouclier (${lang})`, ok, `nom affiché : ${m}`);
    }
    if (nom === "Accueil") {
      const d = await p.ev(`[document.getElementById("hello").textContent, document.getElementById("date").textContent]`);
      res(`Date et salutation (${lang})`, lang === "en" ? /^Good /.test(d[0]) && /[A-Z][a-z]+day/.test(d[1]) : /^Bon/.test(d[0]), d.join(" · "));
    }
  } finally { await p.close(); }
}
// Paramètres du navigateur (textes de Chromium) : « Halo » partout, jamais « Chrome » seul
{
  const p = await page("chrome://settings/");
  try {
    // textes de la page (loadTimeData) : fetch est interdit dans les pages chrome://, import() non
    const r = await p.ev(`import("chrome://resources/js/load_time_data.js").then(m => JSON.stringify(m.loadTimeData.data_ || {})).then(s => {
      const chrome = s.match(/(?<![\\w=-])Chrome(?![\\w-])(?! Web Store| OS| for Testing| Enterprise| Remote Desktop)[^"]{0,40}/g) || [];
      return { chrome: chrome.length, ex: chrome.slice(0, 3), vous: /"(You and Halo|Vous et Halo)"/.exec(s)?.[1] || "" };
    })`);
    const attendu = lang === "en" ? "You and Halo" : "Vous et Halo";
    res(`Paramètres en ${lang === "en" ? "anglais" : "français"}`, r && r.chrome === 0 && r.vous === attendu,
      r ? (r.chrome ? `« Chrome » encore ${r.chrome} fois : ${r.ex.join(" / ")}` : `« ${r.vous} », aucun « Chrome »`) : "page illisible");
  } finally { await p.close(); }
}
process.exit(0);
