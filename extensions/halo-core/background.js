// Halo - service worker : boucliers (liens nettoyés, GPC), raccourcis "!yt" dans la barre
// d'adresse, calculatrice "=" et capture d'écran Ctrl+Maj+S.
import { TRACK, BANGS, calc } from "./shields.js";
import { syncAntiFp } from "./antifp-reg.js";
import { T } from "./i18n.js";
import { autoUpdate } from "./update.js";

const ALL = ["main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object",
  "xmlhttprequest", "ping", "media", "websocket", "webtransport", "webbundle", "other"];

// Moteurs de recherche dont on intercepte "!yt chat" (paramètre q=).
// Une expression par moteur : Chromium limite chaque expression à 2 Ko de mémoire compilée.
const ENGINES = [
  String.raw`www\.google\.[a-z.]+/search`, String.raw`duckduckgo\.com/`, String.raw`www\.bing\.com/search`,
  String.raw`search\.brave\.com/search`, String.raw`www\.qwant\.com/`, String.raw`www\.ecosia\.org/search`
];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function buildRules(opt = { cleanUrls: true, gpc: true }) {
  const rules = [];
  let id = 1;

  // 1. "Ne pas me pister" : Global Privacy Control + Do Not Track envoyés à chaque site
  if (opt.gpc) rules.push({
    id: id++, priority: 1,
    action: { type: "modifyHeaders", requestHeaders: [
      { header: "Sec-GPC", operation: "set", value: "1" },
      { header: "DNT", operation: "set", value: "1" }
    ] },
    condition: { resourceTypes: ALL }
  });

  // 2. Liens nettoyés des traqueurs (utm_…, fbclid, gclid…) : une règle simple par paramètre
  //    (pas d'expression régulière : plus léger, et pas de limite de mémoire)
  if (opt.cleanUrls) for (const p of TRACK) {
    for (const sep of ["?", "&"]) {
      rules.push({
        id: id++, priority: 1,
        action: { type: "redirect", redirect: { transform: { queryTransform: { removeParams: TRACK } } } },
        condition: { urlFilter: sep + p + "=", resourceTypes: ["main_frame", "sub_frame"] }
      });
    }
  }

  // 3. Raccourcis de recherche tapés dans la barre d'adresse : "!yt chat" ou "chat !yt"
  //    (la barre d'adresse envoie au moteur par défaut, on redirige vers le bon site).
  //    L'expression couvre toute l'adresse : sinon Chromium recollerait la fin (&sourceid=…).
  const END = String.raw`(?:[&#].*)?$`;
  for (const [key, [, url]] of Object.entries(BANGS)) {
    const k = esc(key);
    for (const eng of ENGINES) {
      for (const re of [
        String.raw`^https://${eng}\?(?:[^#]*&)?q=(?:%21|!)${k}(?:\+|%20)([^&#]+)` + END,
        String.raw`^https://${eng}\?(?:[^#]*&)?q=([^&#]+?)(?:\+|%20)(?:%21|!)${k}` + END
      ]) {
        rules.push({
          id: id++, priority: 2,
          action: { type: "redirect", redirect: { regexSubstitution: url.replace(/\\/g, "\\\\") + "\\1" } },
          condition: { regexFilter: re, isUrlFilterCaseSensitive: false, resourceTypes: ["main_frame"] }
        });
      }
    }
  }
  return rules;
}

async function installRules() {
  try {
    const old = await chrome.declarativeNetRequest.getDynamicRules();
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: old.map(r => r.id),
      addRules: buildRules(await chrome.storage.local.get({ cleanUrls: true, gpc: true }))
    });
  } catch (e) { console.error("Halo : règles non installées :", e); }
}
chrome.runtime.onInstalled.addListener(installRules);
chrome.runtime.onStartup.addListener(installRules);
// anti-empreinte (Réglages Halo > Boucliers)
chrome.runtime.onInstalled.addListener(syncAntiFp);
chrome.runtime.onStartup.addListener(syncAntiFp);
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.antiFp) syncAntiFp(); });

// Thème de la barre du haut (Patch 13) : le navigateur suit la clé « theme » quand on la change ;
// à chaque démarrage on la lui redonne (clé « barTheme », qui change toujours).
const syncBarTheme = async () => {
  const { theme } = await chrome.storage.local.get("theme");
  await chrome.storage.local.set({ barTheme: { t: theme || "neon", at: Date.now() } });
};
chrome.runtime.onInstalled.addListener(syncBarTheme);
chrome.runtime.onStartup.addListener(syncBarTheme);

// Mise à jour automatique : 2 min après le démarrage, puis toutes les 6 h tant que Halo est ouvert
// (GitHub n'est interrogé qu'une fois par jour ; voir autoUpdate dans update.js).
const planMaj = () => chrome.alarms.create("halo-maj", { delayInMinutes: 2, periodInMinutes: 360 });
chrome.runtime.onInstalled.addListener(planMaj);
chrome.runtime.onStartup.addListener(planMaj);
chrome.alarms.onAlarm.addListener(a => { if (a.name === "halo-maj") autoUpdate().catch(() => {}); });

// Écran de bienvenue (thème, import depuis Chrome / Edge / Opera…, navigateur par défaut) :
// une seule fois, au premier lancement d'un nouveau profil (pas après une mise à jour).
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== "install") return;
  const { bienvenue } = await chrome.storage.local.get("bienvenue");
  if (bienvenue) return;
  await chrome.storage.local.set({ bienvenue: true });
  chrome.tabs.create({ url: chrome.runtime.getURL("bienvenue.html"), active: true });
});
syncAntiFp();
// réglages changés dans le panneau -> règles mises à jour
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && (c.cleanUrls || c.gpc)) installRules(); });

// Bouton engrenage (en haut à droite) : ouvre le panneau Réglages sur le côté, comme dans Halo 1.3.3
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
// bulle du bouton (le manifeste est en français)
chrome.action.setTitle({ title: T("Réglages Halo", "Halo Settings") }).catch(() => {});

// ---------- Calculatrice : taper "=" puis Espace dans la barre d'adresse, puis "12*7+3" ----------
const CALC_AIDE = T("Calculatrice Halo : tape un calcul (ex. 12*7+3)", "Halo calculator: type a sum (e.g. 12*7+3)");
chrome.omnibox.setDefaultSuggestion({ description: CALC_AIDE });
chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  const r = calc(text);
  chrome.omnibox.setDefaultSuggestion({
    description: r == null ? CALC_AIDE : `${text.trim()} = ${r}   ${T("(Entrée pour copier)", "(Enter to copy)")}`
  });
  suggest([]);
});
chrome.omnibox.onInputEntered.addListener(async text => {
  const r = calc(text);
  if (r != null) await copy(r);
});

async function copy(text) {
  const url = "offscreen.html";
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({ url, reasons: ["CLIPBOARD"], justification: "Copier le résultat du calcul" });
  }
  await chrome.runtime.sendMessage({ type: "halo-copy", text });
}

// ---------- Capture d'écran (Ctrl+Maj+S) -> Téléchargements\Halo ----------
chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== "capture") return;
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(undefined, { format: "png" });
    const d = new Date(), p = n => String(n).padStart(2, "0");
    const name = `Halo/${T("Capture", "Screenshot")} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.png`;
    await chrome.downloads.download({ url: dataUrl, filename: name, saveAs: false });
  } catch (e) { console.warn("Capture impossible sur cette page :", e); }
});
