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

  // ---------- « Mettre à jour » dans Halo lance le programme de mise à jour (faux HaloMaj.exe de 08) ----------
  await run("Mise à jour dans Halo", async () => {
    const fs = await import("node:fs");
    const log = process.env.HALO_FAUX_MAJ;
    const panel = await open("chrome-extension://miefahhbeccjbcphkajpnohlhmecagdm/panel.html"); await sleep(1500);
    // une version fictive 9.9.9, puis clic sur le bouton comme l'utilisateur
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
