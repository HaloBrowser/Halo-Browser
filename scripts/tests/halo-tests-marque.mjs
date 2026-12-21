// Halo n'affiche ni « Chrome » ni « Chromium » (1.0.5) : appelé par halo-tests.mjs
// Lit le texte VISIBLE des pages internes (y compris dans les composants), comme le voit l'utilisateur.
const VISIBLE_TEXT = `(() => {
  const out = new Set();
  const walk = n => {
    if (n.nodeType === 3) {
      const el = n.parentElement, t = n.textContent.trim();
      if (t && el && el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) out.add(t.replace(/\\s+/g, " "));
      return;
    }
    if (n.nodeType === 1) {
      if (["SCRIPT", "STYLE", "TEMPLATE"].includes(n.tagName)) return;
      if (n.checkVisibility && !n.checkVisibility()) return;
      for (const a of ["aria-label", "title", "placeholder", "alt"]) { const v = n.getAttribute(a); if (v) out.add(v); }
      if (n.shadowRoot) walk(n.shadowRoot);
    }
    for (const c of n.childNodes) walk(c);
  };
  walk(document.documentElement); out.add(document.title);
  return [...out];
})()`;
// noms réels de produits, qu'on a le droit de citer
const ALLOWED = /Chrome Web Store|Chrome for Testing|Chromium Authors|Google Chrome Extension/;
const BAD = /(?<![\w-])(Chrome|Chromium)(?![\w-])|chrome:\/\//;
// ce qui doit avoir disparu des Paramètres (fonctions Google coupées)
const GONE = /Services Google|IA dans Halo|Mode IA de Google|Gemini|Google Wallet|Poser une question à Google/;

export default async function ({ open, result, run, sleep }) {
  await run("Aucun Chrome / Chromium affiché", async () => {
    const pages = ["chrome://settings/", "chrome://settings/help", "chrome://settings/privacy", "chrome://settings/security",
      "chrome://settings/autofill", "chrome://settings/search", "chrome://settings/appearance", "chrome://settings/languages",
      "chrome://settings/manageProfile", "chrome://history/", "chrome://downloads/", "chrome://bookmarks/",
      "chrome://password-manager/passwords", "chrome://extensions/", "chrome://management/"];
    const bad = [], gone = [];
    for (const u of pages) {
      const p = await open(u); await sleep(2500);
      const texts = await p.ev(VISIBLE_TEXT);
      for (const t of texts || []) {
        if (BAD.test(t.replace(ALLOWED, ""))) bad.push(u.replace("chrome://", "") + " : " + t.slice(0, 80));
        if (u.startsWith("chrome://settings") && GONE.test(t)) gone.push(u.replace("chrome://", "") + " : " + t.slice(0, 80));
      }
      await p.close();
    }
    result("Aucun Chrome / Chromium affiché", bad.length === 0, bad.length ? bad.slice(0, 6).join(" | ") : pages.length + " pages vérifiées");
    result("Fonctions Google masquées", gone.length === 0, gone.length ? gone.slice(0, 6).join(" | ") : "Services Google, IA, Gemini, Wallet : absents");
  });

  // ---------- l'accueil ouvert suit le thème choisi ailleurs (Réglages Halo), sans recharger ----------
  await run("Accueil suit le thème en direct", async () => {
    const CORE = "miefahhbeccjbcphkajpnohlhmecagdm";
    const home = await open(`chrome-extension://${CORE}/home.html`); await sleep(2000);
    const panel = await open(`chrome-extension://${CORE}/panel.html`); await sleep(1500);
    const lire = () => home.ev(`getComputedStyle(document.body).backgroundColor`);
    const avant = await lire();
    await panel.ev(`chrome.storage.local.set({ theme: "foret" })`); await sleep(1000);
    const foret = await lire();
    await panel.ev(`chrome.storage.local.set({ theme: "neon" })`); await sleep(1000);
    const neon = await lire();
    await panel.close(); await home.close();
    // Forêt : fond #07130c = rgb(7, 19, 12) ; Néon : #0d0b1e = rgb(13, 11, 30)
    result("Accueil suit le thème en direct", foret === "rgb(7, 19, 12)" && neon === "rgb(13, 11, 30)", `avant ${avant}, forêt ${foret}, néon ${neon}`);
  });

  const CORE = "miefahhbeccjbcphkajpnohlhmecagdm";
  // ---------- écran de bienvenue ouvert au premier lancement ----------
  await run("Écran de bienvenue", async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${process.argv[2]}/json/list`)).json();
    const ouvert = tabs.some(t => t.url.startsWith(`chrome-extension://${CORE}/bienvenue.html`));
    const p = await open(`chrome-extension://${CORE}/bienvenue.html`); await sleep(1500);
    const etat = await p.ev(`({ themes: document.querySelectorAll(".th").length, titre: document.querySelector("#s1 h1").textContent })`);
    await p.close();
    result("Écran de bienvenue", ouvert && etat.themes === 7, `ouvert au 1er lancement=${ouvert}, ${etat.themes} thèmes, « ${etat.titre} »`);
  });

  // ---------- import depuis « Chrome » (faux profil tests\import-test : 3 favoris, 2 pages d'historique) ----------
  await run("Import d'un autre navigateur", async () => {
    const p = await open(`chrome-extension://${CORE}/bienvenue.html%23importer`);   // %23 = « # » (sinon perdu dans /json/new)
    for (let i = 0; i < 30 && !(await p.ev(`document.querySelectorAll(".nav").length`)); i++) await sleep(500);
    const liste = await p.ev(`[...document.querySelectorAll(".nav")].map(n => n.querySelector(".tx").innerText.replace(/\\n/g, " : "))`);
    const ligne = await p.ev(`[...document.querySelectorAll(".nav")].findIndex(n => /Google Chrome/.test(n.innerText))`);
    await p.ev(`document.querySelectorAll(".nav button")[${ligne}].click()`);
    let res = null;
    for (let i = 0; i < 40 && !res; i++) { await sleep(500); res = await p.ev(`chrome.storage.local.get("importRes").then(r => r.importRes || null)`); }
    await sleep(1000);
    await p.close();
    // les favoris sont bien dans Halo (gestionnaire de favoris)
    const bm = await open("chrome://bookmarks/"); await sleep(2000);
    // « Exemple Halo 2 » doit rester dans son sous-dossier « Dossier test »
    const favs = await bm.ev(`(async () => {
      const x = await chrome.bookmarks.search("exemple-import-halo");
      return Promise.all(x.map(async b => b.title + " (" + (await chrome.bookmarks.get(b.parentId))[0].title + ")"));
    })()`);
    await bm.close();
    result("Import d'un autre navigateur", liste.some(l => /Google Chrome.*3 favoris/.test(l)) && res && res.ok && res.favoris === 3 && res.historique === 2 && favs.length === 3 && favs.includes("Exemple Halo 2 (Dossier test)"),
      `liste : ${liste.join(" | ")} → favoris ${res && res.favoris}, historique ${res && res.historique}, dans Halo : ${favs.join(", ")}`);
  });

  // ---------- accueil : image du jour, météo, notes, graphique ----------
  await run("Accueil : fond d'écran et widgets", async () => {
    const panel = await open(`chrome-extension://${CORE}/panel.html`); await sleep(1000);
    await panel.ev(`chrome.storage.local.set({ accueil: { fond: "jour", flou: 4, sombre: 40, widgets: { stats: true, semaine: true, meteo: true, notes: true }, ville: { nom: "Lausanne", lat: 46.516, lon: 6.633 } } })`);
    const home = await open(`chrome-extension://${CORE}/home.html`); await sleep(7000);
    const e = await home.ev(`({ fond: document.getElementById("wall").classList.contains("on") && /wikimedia/.test(document.getElementById("wall").style.backgroundImage),
      credit: document.getElementById("wallCredit").textContent.slice(0, 50), meteo: document.getElementById("meteo").innerText.replace(/\\n/g, " "),
      notes: !document.getElementById("notes").hidden, barres: document.querySelectorAll("#semaine .bar").length })`);
    await home.close();
    // météo et notes désactivées : leurs cartes doivent être invisibles (pas de rectangle vide)
    await panel.ev(`chrome.storage.local.set({ accueil: { fond: "aucun", flou: 0, sombre: 35, widgets: { stats: true, semaine: true, meteo: false, notes: false }, ville: null } })`);
    const h2 = await open(`chrome-extension://${CORE}/home.html`); await sleep(2500);
    const off = await h2.ev(`({ meteo: getComputedStyle(document.getElementById("meteo")).display, notes: getComputedStyle(document.getElementById("notes")).display,
      bouton: !!document.getElementById("widgetBtn") })`);
    await h2.close();
    e.cache = off.meteo === "none" && off.notes === "none" && off.bouton;
    e.detailCache = `cartes cachées : météo=${off.meteo} notes=${off.notes}, bouton Widgets=${off.bouton}`;
    await panel.ev(`chrome.storage.local.remove(["accueil", "fondJour", "meteoCache"])`); await panel.close();
    result("Accueil : fond d'écran et widgets", e.fond && /°/.test(e.meteo) && e.notes && e.barres === 7 && e.cache,
      `image du jour=${e.fond} (« ${e.credit}… »), météo « ${e.meteo} », notes=${e.notes}, graphique ${e.barres} jours ; ${e.detailCache}`);
  });

  // ---------- « Mettre à jour » dans Halo lance le programme de mise à jour (faux HaloMaj.exe de 08) ----------
  await run("Mise à jour dans Halo", async () => {
    const fs = await import("node:fs");
    const log = process.env.HALO_FAUX_MAJ;
    const panel = await open("chrome-extension://miefahhbeccjbcphkajpnohlhmecagdm/panel.html"); await sleep(1500);
    // une version fictive 9.9.9, puis clic sur le bouton comme l'utilisateur (sans la mise à jour automatique)
    await panel.ev(`chrome.alarms.clearAll()`);
    await panel.ev(`chrome.storage.local.set({ upd: { latest: "9.9.9", url: "", checked: Date.now() } })`); await sleep(800);
    const avant = await panel.ev(`document.getElementById("updGet").textContent`);
    await panel.ev(`document.getElementById("updGet").click()`); await sleep(500);
    const pendant = await panel.ev(`document.getElementById("updStatus").textContent`);
    let statut = null;
    for (let i = 0; i < 30 && !statut; i++) { await sleep(500); statut = await panel.ev(`chrome.storage.local.get("majStatus").then(r => r.majStatus || null)`); }
    await sleep(500);
    const apres = await panel.ev(`(b => b.hidden ? "(caché)" : b.textContent)(document.getElementById("updGet"))`);
    const args = log && fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "(pas lancé)";
    await panel.ev(`chrome.storage.local.remove(["upd", "majPending", "majStatus", "haloCmd"])`);
    await panel.close();
    result("Mise à jour dans Halo", avant === "Mettre à jour vers Halo 9.9.9" && /télécharge/.test(pendant) && args === "--maj"
      && statut && statut.code === 10 && apres === "Redémarrer Halo",
      `bouton « ${avant} » → « ${pendant.slice(0, 40)}… » → programme lancé avec « ${args} », code ${statut && statut.code} → « ${apres} »`);
  });
}
