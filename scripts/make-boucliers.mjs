// Halo V4 - fabrique "Boucliers Halo" à partir d'uBlock Origin Lite (vendor\ubol, non modifié)
// - nom "Boucliers Halo" dans toutes les langues, icône bouclier Halo, identifiant fixe (clé)
// - mode par défaut "optimal" partout (pubs, traqueurs, pubs YouTube), compteur sur l'icône
// uBlock Origin Lite : (c) Raymond Hill, licence GPLv3 (voir LICENSE.txt, conservé dans la copie).
// Usage : node make-boucliers.mjs <vendor\ubol> <dossier de sortie> <branding\toolbar> <config\keys\ids.json>
import fs from "node:fs";
import path from "node:path";

const [src, dst, icons, idsFile, popupDir] = process.argv.slice(2);
const NAME = "Boucliers Halo";

fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });

// manifest : identifiant fixe + nom court
const mf = path.join(dst, "manifest.json");
const m = JSON.parse(fs.readFileSync(mf, "utf8"));
m.key = JSON.parse(fs.readFileSync(idsFile, "utf8"))["halo-boucliers"].key;
m.short_name = NAME;
m.author = "Halo (moteur : uBlock Origin Lite, Raymond Hill)";
// fenêtre du bouclier façon Halo (haloV4\boucliers)
if (popupDir) {
  fs.cpSync(popupDir, dst, { recursive: true });
  m.action.default_popup = "halo-popup.html";
  m.action.default_title = NAME;
}
// Chargé comme composant interne, Chromium n'applique pas les traductions du manifeste :
// on remplace les __MSG_…__ par le texte français (ou anglais à défaut)
const msgs = loc => { try { return JSON.parse(fs.readFileSync(path.join(dst, "_locales", loc, "messages.json"), "utf8")); } catch { return {}; } };
const fr = msgs("fr"), en = msgs(m.default_locale || "en");
const resolve = v => typeof v === "string"
  ? v.replace(/__MSG_(\w+)__/g, (_, k) => k === "extName" ? NAME : (fr[k] || en[k] || {}).message || "")
  : Array.isArray(v) ? v.map(resolve) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)])) : v;
Object.assign(m, resolve(m));
m.name = NAME;
fs.writeFileSync(mf, JSON.stringify(m, null, 2) + "\n");

// nom affiché (toutes les langues)
let n = 0;
for (const loc of fs.readdirSync(path.join(dst, "_locales"))) {
  const f = path.join(dst, "_locales", loc, "messages.json");
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, "utf8"));
  if (j.extName) { j.extName.message = NAME; n++; }
  if (j.dashboardName) j.dashboardName.message = NAME + (loc === "fr" ? " — Réglages" : " — Settings");
  if (loc === "fr" && j.extShortDesc) j.extShortDesc.message = "Bloque les pubs, les traqueurs et les pubs YouTube.";
  fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
}

// Pas de réglages d'entreprise (storage.managed) : en composant interne, Chromium ne répond jamais
// à cette lecture et le moteur reste bloqué au démarrage.
{
  const ef = path.join(dst, "js", "ext.js");
  const old = "if ( browser?.storage?.managed instanceof Object === false ) { return; }";
  let t = fs.readFileSync(ef, "utf8");
  if (!t.includes(old)) throw new Error("ext.js : adminRead introuvable");
  fs.writeFileSync(ef, t.replace(old, "if ( browser ) { return; } // HALO: pas de stratégies d'entreprise"));
  const mm = JSON.parse(fs.readFileSync(mf, "utf8"));
  delete mm.storage;
  fs.writeFileSync(mf, JSON.stringify(mm, null, 2) + "\n");
}

// Statistiques pour la page d'accueil (requêtes bloquées, bande passante, temps gagné)
if (popupDir) {
  const bf = path.join(dst, "js", "background.js");
  fs.appendFileSync(bf, "\nimport '../halo-stats.js'; // HALO: statistiques de la page d'accueil\n");
  const mm = JSON.parse(fs.readFileSync(mf, "utf8"));
  if (!mm.permissions.includes("declarativeNetRequestFeedback")) mm.permissions.push("declarativeNetRequestFeedback");
  fs.writeFileSync(mf, JSON.stringify(mm, null, 2) + "\n");
}

// icônes : bouclier Halo (actif / désactivé sur le site)
for (const s of [16, 32, 64, 128, 512]) {
  for (const off of ["", "_off"]) {
    const from = path.join(icons, `shield_${s}${off}.png`), to = path.join(dst, "img", `icon_${s}${off}.png`);
    if (fs.existsSync(from) && (fs.existsSync(to) || off === "")) fs.copyFileSync(from, to);
  }
}
console.log(`${NAME} : ${n} langues renommées, icônes remplacées -> ${dst}`);
