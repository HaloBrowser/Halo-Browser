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
}
