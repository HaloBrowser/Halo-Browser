// Halo V4 - fabrique "Boucliers Halo" à partir d'uBlock Origin Lite (vendor\ubol, non modifié)
// - nom "Boucliers Halo" en français, "Halo Shields" dans les autres langues, icône bouclier Halo, identifiant fixe (clé)
// - mode par défaut "optimal" partout (pubs, traqueurs, pubs YouTube), compteur sur l'icône
// uBlock Origin Lite : (c) Raymond Hill, licence GPLv3 (voir LICENSE.txt, conservé dans la copie).
// Usage : node make-boucliers.mjs <vendor\ubol> <dossier de sortie> <branding\toolbar> <config\keys\ids.json>
import fs from "node:fs";
import path from "node:path";

const [src, dst, icons, idsFile, popupDir] = process.argv.slice(2);
const NAME = "Boucliers Halo", NAME_EN = "Halo Shields";
const YT = ["https://www.youtube.com/*", "https://m.youtube.com/*", "https://music.youtube.com/*", "https://www.youtube-nocookie.com/*"];
const YT_OFF = "halo-bouclier-coupe";   // noté dans YouTube seulement quand l'utilisateur y coupe le Bouclier
// Encarts des suggestions : UNIQUEMENT des règles officielles (EasyList / uBlock), au mot près. Ne jamais cacher
// un emplacement tout court (ytd-ad-slot-renderer, #player-ads…) : YouTube pose de faux emplacements pour
// repérer les bloqueurs, et les listes ont une exception exprès pour #player-ads (constaté le 2026-12-30).
const YT_RULES = [
  "ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer)",
  "#contents > ytd-rich-item-renderer:has(> ytd-ad-slot-renderer)",
  "ytd-item-section-renderer > .ytd-item-section-renderer > ytd-ad-slot-renderer.style-scope",
  ".ytd-watch-flexy > .ytd-watch-next-secondary-results-renderer > ytd-ad-slot-renderer.ytd-watch-next-secondary-results-renderer",
];
const YT_CSS = YT_RULES.join(",") + "{display:none!important}";
const MSG_NAME = "__MSG_extName__";   // traduit par Chromium (module chargé comme extension, pas comme composant)

fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });

// manifest : identifiant fixe + nom court
const mf = path.join(dst, "manifest.json");
const m = JSON.parse(fs.readFileSync(mf, "utf8"));
m.key = JSON.parse(fs.readFileSync(idsFile, "utf8"))["halo-boucliers"].key;
m.short_name = MSG_NAME;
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
  // langue de la fenêtre du bouclier : mêmes fichiers que halo-core (français ou anglais)
  const core = path.join(popupDir, "..", "extensions", "halo-core");
  fs.copyFileSync(path.join(core, "i18n.js"), path.join(dst, "halo-i18n.js"));
  fs.copyFileSync(path.join(core, "langue.js"), path.join(dst, "halo-langue.js"));
  m.action.default_popup = "halo-popup.html";
  m.action.default_title = MSG_NAME;
}
// Textes du manifeste (__MSG_…__) : Chromium les traduit selon la langue de Halo (_locales)
m.name = MSG_NAME;
fs.writeFileSync(mf, JSON.stringify(m, null, 2) + "\n");

// nom affiché : français ou anglais
let n = 0;
for (const loc of fs.readdirSync(path.join(dst, "_locales"))) {
  const f = path.join(dst, "_locales", loc, "messages.json");
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, "utf8"));
  const fr = /^fr/.test(loc);
  if (j.extName) { j.extName.message = fr ? NAME : NAME_EN; n++; }
  if (j.dashboardName) j.dashboardName.message = fr ? NAME + " — Réglages" : NAME_EN + " — Settings";
  if (j.extShortDesc) j.extShortDesc.message = fr ? "Bloque les pubs, les traqueurs et les pubs YouTube." : "Blocks ads, trackers and YouTube ads.";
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
  // YouTube : les scripts d'uBlock (non modifiés) sont déclarés dans le manifeste, donc présents dès
  // la 1re page ouverte au lancement. Enregistrés « à chaud » par le moteur, ils arrivent trop tard :
  // page à moitié protégée -> pubs, et YouTube repère le bloqueur (constaté le 2026-12-29).
  // Bouclier coupé sur YouTube : halo-yt-<monde>.js vide la liste des sites, uBlock ne fait plus rien.
  mm.content_scripts = mm.content_scripts || [];
  const details = JSON.parse(fs.readFileSync(path.join(dst, "rulesets", "ruleset-details.json"), "utf8"));
  const actives = details.filter(d => d.enabled || /^fra-/.test(d.id)).map(d => d.id);
  for (const world of ["ISOLATED", "MAIN"]) {
    const dir = `rulesets/scripting/scriptlet/${world.toLowerCase()}`;
    const files = actives.map(id => `${dir}/${id}.js`).filter(f => fs.existsSync(path.join(dst, f)));
    if (!files.includes(`${dir}/ublock-filters.js`)) throw new Error("scripts uBlock pour YouTube introuvables : " + world);
    const begin = fs.readFileSync(path.join(dst, dir, "scriptlet-begin.js"), "utf8");
    const secret = /\}\)\("([0-9a-f-]{36})"\);/.exec(begin);
    if (!secret || !begin.includes("scriptletGlobals.origins")) throw new Error("scriptlet-begin.js : format inattendu");
    const guard = `halo-yt-${world.toLowerCase()}.js`;
    fs.writeFileSync(path.join(dst, guard), "// HALO : Bouclier coupé sur YouTube -> les scripts d'uBlock qui suivent ne font rien\n" +
      `(() => { try { if (localStorage.getItem("${YT_OFF}") === "1") self["${secret[1]}"].origins = [];` +
      // encarts pub des suggestions : cachés par le moteur (insertCSS, rien n'est ajouté dans la page),
      // car ses règles d'affichage arrivent elles aussi trop tard pour la 1re page
      (world === "ISOLATED" ? ` else chrome.runtime.sendMessage({ what: "insertCSS", css: ${JSON.stringify(YT_CSS)} }).catch(() => {});` : "") +
      ` } catch {} })();\n`);
    mm.content_scripts.push({ matches: YT, js: [`${dir}/scriptlet-begin.js`, guard, ...files, `${dir}/scriptlet-end.js`],
      run_at: "document_start", all_frames: true, world });
  }
  fs.writeFileSync(mf, JSON.stringify(mm, null, 2) + "\n");
}

// YouTube est servi par le manifeste (ci-dessus) : le moteur ne doit pas y charger ses scripts une
// deuxième fois. halo-yt-mode-*.js retient dans la page si le Bouclier est coupé sur YouTube.
if (popupDir) {
  fs.writeFileSync(path.join(dst, "halo-yt-mode-off.js"), `try { localStorage.setItem("${YT_OFF}", "1"); } catch {}\n`);
  fs.writeFileSync(path.join(dst, "halo-yt-mode-on.js"), `try { localStorage.removeItem("${YT_OFF}"); } catch {}\n`);
  const sf = path.join(dst, "js", "scripting-manager.js");
  let t = fs.readFileSync(sf, "utf8");
  const imp = "import { getFilteringModeDetails } from './mode-manager.js';";
  const after = "        registerToolbarIconToggler(context),\n    ]);";
  if (!t.includes(imp) || !t.includes(after)) throw new Error("scripting-manager.js : points d'ancrage introuvables");
  t = t.replace(imp, "import { getFilteringModeDetails, getFilteringMode } from './mode-manager.js';");
  t = t.replace(after, after + "\n    await registerHaloYouTube(context); // HALO");
  t += `
/******************************************************************************/

// HALO : YouTube (voir make-boucliers.mjs)
async function registerHaloYouTube(context) {
    const matches = ${JSON.stringify(YT)};
    for ( const script of context.toAdd ) {
        if ( /^scriptlets-(isolated|main)$/.test(script.id) === false ) { continue; }
        script.excludeMatches = [ ...(script.excludeMatches || []), ...matches ];
    }
    const actif = await getFilteringMode('www.youtube.com') >= 2;
    const file = actif ? 'halo-yt-mode-on.js' : 'halo-yt-mode-off.js';
    context.toAdd.push({ id: 'halo-yt-mode', js: [ '/' + file ], matches, runAt: 'document_start' });
    // onglets YouTube déjà ouverts : prêts pour le rechargement qui suit le changement de mode
    const tabs = await browser.tabs.query({ url: matches }).catch(( ) => []);
    await Promise.all(tabs.map(tab => browser.scripting.executeScript({
        target: { tabId: tab.id }, files: [ file ],
    }).catch(( ) => { })));
}
`;
  fs.writeFileSync(sf, t);
  // profils existants : si ce réglage n'est pas encore enregistré, on réenregistre tout
  const bg = path.join(dst, "js", "background.js");
  let b = fs.readFileSync(bg, "utf8");
  const oldStart = "    const scripts = await getRegisteredContentScripts();\n    if ( scripts.length === 0 ) {";
  if (!b.includes(oldStart)) throw new Error("background.js : start() introuvable");
  b = b.replace(oldStart, "    const scripts = await getRegisteredContentScripts();\n    if ( scripts.length === 0 || scripts.includes('halo-yt-mode') === false ) { // HALO");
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
