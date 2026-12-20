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
// Numéro de version unique à chaque build (4e nombre) : sinon Chrome garde l'ancien code du
// moteur en cache dans les profils existants, et les mises à jour du Bouclier ne s'appliquent pas.
{
  const stampFile = path.join(path.dirname(idsFile), "..", "boucliers-build.txt");
  let last = 0; try { last = parseInt(fs.readFileSync(stampFile, "utf8"), 10) || 0; } catch {}
  let stamp = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 3600000); // heures depuis 2026
  if (stamp <= last) stamp = last + 1;
  if (stamp > 65535) throw new Error("numéro de build du Bouclier trop grand");
  fs.writeFileSync(stampFile, String(stamp) + "\n");
  m.version = m.version.split(".").slice(0, 3).join(".") + "." + stamp;
  // Chrome garde le service worker (et ses modules) enregistré tant que son adresse ne change
  // pas, même si les fichiers changent : nouveau point d'entrée à chaque build.
  const swName = `js/halo-sw-${stamp}.js`;
  if (m.background.service_worker.replace(/^\//, "") !== "js/background.js") throw new Error("service worker inattendu");
  fs.writeFileSync(path.join(dst, swName), "import './background.js'; // HALO: point d'entrée unique par build\n");
  m.background.service_worker = "/" + swName;
  const uf = path.join(dst, "js", "utils.js");
  const re = "const match = /^(\\d+)\\.(\\d+)\\.(\\d+)$/.exec(version);";
  let u = fs.readFileSync(uf, "utf8");
  if (!u.includes(re)) throw new Error("utils.js : intFromVersion introuvable");
  fs.writeFileSync(uf, u.replace(re, "const match = /^(\\d+)\\.(\\d+)\\.(\\d+)(?:\\.\\d+)?$/.exec(version); // HALO: 4e nombre = build"));
}
m.author = "Halo (moteur : uBlock Origin Lite, Raymond Hill)";
// Listes « gênes » activées par défaut dans Halo : bandeaux cookies, « Se connecter avec Google »
// et autres fenêtres, incitations aux notifications. uBlock les ajoute aussi aux profils existants
// à la mise à jour (patchDefaultRulesets compare les listes par défaut d'une version à l'autre).
{
  const HALO_LISTS = ["annoyances-cookies", "annoyances-others", "annoyances-notifications"];
  const df = path.join(dst, "rulesets", "ruleset-details.json");
  const details = JSON.parse(fs.readFileSync(df, "utf8"));
  for (const id of HALO_LISTS) {
    const d = details.find(x => x.id === id);
    const r = m.declarative_net_request.rule_resources.find(x => x.id === id);
    if (!d || !r) throw new Error("liste uBlock introuvable : " + id);
    d.enabled = true; r.enabled = true;
  }
  fs.writeFileSync(df, JSON.stringify(details));
}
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
  // Protection YouTube aussi déclarée dans le manifeste : prête dès le démarrage de Halo.
  // (les scripts enregistrés « à chaud » plus bas arrivent trop tard pour la 1re page ouverte
  // au lancement -> pub sur la 1re vidéo, constaté le 2026-12-20). Le script ne s'exécute qu'une fois.
  mm.content_scripts = mm.content_scripts || [];
  mm.content_scripts.push({
    matches: ["https://www.youtube.com/*", "https://m.youtube.com/*", "https://music.youtube.com/*", "https://www.youtube-nocookie.com/*"],
    js: ["halo-youtube.js"], run_at: "document_start", all_frames: true, world: "MAIN",
  });
  fs.writeFileSync(mf, JSON.stringify(mm, null, 2) + "\n");
}

// Protection YouTube Halo (boucliers\halo-youtube.js) : ajoutée aux scripts que le moteur
// enregistre lui-même, pour suivre le mode choisi (Normal/Strict) et l'autorisation par site.
if (popupDir) {
  const sf = path.join(dst, "js", "scripting-manager.js");
  let t = fs.readFileSync(sf, "utf8");
  const imp = "import { getFilteringModeDetails } from './mode-manager.js';";
  const call = "        registerToolbarIconToggler(context),\n    ]);";
  if (!t.includes(imp) || !t.includes(call)) throw new Error("scripting-manager.js : points d'ancrage introuvables");
  t = t.replace(imp, "import { getFilteringModeDetails, getFilteringMode } from './mode-manager.js';");
  t = t.replace(call, "        registerToolbarIconToggler(context),\n        registerHaloYouTube(context), // HALO\n    ]);");
  t += `
/******************************************************************************/

// HALO : protection YouTube, active en mode Normal (optimal) ou Strict (complete)
async function registerHaloYouTube(context) {
    const level = await getFilteringMode('www.youtube.com');
    if ( level < 2 ) { return; }
    context.toAdd.push({
        id: 'halo-youtube',
        js: [ '/halo-youtube.js' ],
        matches: [
            'https://www.youtube.com/*',
            'https://m.youtube.com/*',
            'https://music.youtube.com/*',
            'https://www.youtube-nocookie.com/*',
        ],
        allFrames: true,
        runAt: 'document_start',
        world: 'MAIN',
    });
}
`;
  fs.writeFileSync(sf, t);
  // profils existants : si la protection YouTube n'est pas encore enregistrée, on réenregistre tout
  const bg = path.join(dst, "js", "background.js");
  let b = fs.readFileSync(bg, "utf8");
  const oldStart = "    const scripts = await getRegisteredContentScripts();\n    if ( scripts.length === 0 ) {";
  if (!b.includes(oldStart)) throw new Error("background.js : start() introuvable");
  b = b.replace(oldStart, "    const scripts = await getRegisteredContentScripts();\n    if ( scripts.length === 0 || scripts.includes('halo-youtube') === false ) { // HALO");
  fs.writeFileSync(bg, b);
}

// icônes : bouclier Halo (actif / désactivé sur le site)
for (const s of [16, 32, 64, 128, 512]) {
  for (const off of ["", "_off"]) {
    const from = path.join(icons, `shield_${s}${off}.png`), to = path.join(dst, "img", `icon_${s}${off}.png`);
    if (fs.existsSync(from) && (fs.existsSync(to) || off === "")) fs.copyFileSync(from, to);
  }
}
console.log(`${NAME} : ${n} langues renommées, icônes remplacées -> ${dst}`);
