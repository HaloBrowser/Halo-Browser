// Panneau Réglages de Halo (panneau latéral, bouton engrenage en haut à droite)
import { BANGS, THEMES, themeOf, customKey } from "./shields.js";
import { HALO_VERSION, RELEASES_PAGE, checkUpdate, isNewer, updatesEnabled, startUpdate, restartHalo, updateView, UPDATE_KEYS } from "./update.js";
import { syncAntiFp } from "./antifp-reg.js";
import { T } from "./i18n.js";

const $ = id => document.getElementById(id);
const BOUCLIERS_ID = "imieocpgjlpfkejjgiopifjhndgfnhbd";   // extension "Boucliers Halo" (clé fixe)

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 1800);
}

$("ver").textContent = "Halo " + HALO_VERSION;

// ---------- Thème ----------
function applyTheme(key) {
  const t = themeOf(key), r = document.documentElement.style;
  for (const k of ["a1", "a2", "page", "fg", "glass", "bg1", "bg2", "inp"]) r.setProperty("--" + k, t[k]);
  const perso = /^c:/.test(key || "");
  document.querySelectorAll(".swatch").forEach(s => s.classList.toggle("on", perso ? s.dataset.k === "perso" : s.dataset.k === key));
  if (perso) { $("perso1").value = t.a1; $("perso2").value = t.a2; persoSwatch.style.background = `linear-gradient(135deg,${t.a1},${t.a2})`; }
}
for (const [k, t] of Object.entries(THEMES)) {
  const s = document.createElement("div");
  s.className = "swatch"; s.dataset.k = k; s.title = t.n;
  s.style.background = `linear-gradient(135deg,${t.a1},${t.a2})`;
  s.onclick = () => { chrome.storage.local.set({ theme: k }); applyTheme(k); toast(T("Thème ", "Theme: ") + t.n); };
  $("themes").appendChild(s);
}
// thème sur mesure : 2 couleurs au choix (la barre du haut suit aussi)
const persoSwatch = document.createElement("div");
persoSwatch.className = "swatch perso"; persoSwatch.dataset.k = "perso"; persoSwatch.title = T("Sur mesure : tes 2 couleurs", "Custom: your 2 colors");
persoSwatch.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
persoSwatch.onclick = () => $("perso").hidden = !$("perso").hidden;
$("themes").appendChild(persoSwatch);
const setPerso = () => { const k = customKey($("perso1").value, $("perso2").value); chrome.storage.local.set({ theme: k }); applyTheme(k); };
for (const id of ["perso1", "perso2"]) $(id).addEventListener("change", () => { setPerso(); toast(T("Thème sur mesure", "Custom theme")); });

// ---------- Réglages enregistrés (boucliers) ----------
const DEF = { theme: "neon", cleanUrls: true, gpc: true };
const s = await chrome.storage.local.get(DEF);
applyTheme(s.theme);
for (const k of ["cleanUrls", "gpc"]) {
  $(k).checked = !!s[k];
  $(k).onchange = e => { chrome.storage.local.set({ [k]: e.target.checked }); toast(T("Enregistré", "Saved")); };
}
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.theme) applyTheme(c.theme.newValue); });

// ---------- Liens vers les pages du navigateur ----------
document.querySelectorAll("[data-open]").forEach(el => el.addEventListener("click", e => {
  e.preventDefault();
  chrome.tabs.create({ url: el.dataset.open });
}));
$("shieldsettings").onclick = () => chrome.tabs.create({ url: `chrome-extension://${BOUCLIERS_ID}/dashboard.html` });

// ---------- Effacer les données ----------
$("clgo").onclick = async () => {
  const range = +$("clrange").value;
  const what = {
    history: $("clhist").checked,
    cookies: $("clcookies").checked, localStorage: $("clcookies").checked, indexedDB: $("clcookies").checked,
    serviceWorkers: $("clcookies").checked, cacheStorage: $("clcookies").checked,
    cache: $("clcache").checked,
    downloads: $("cldl").checked
  };
  if (!Object.values(what).some(Boolean)) return toast(T("Rien de coché", "Nothing selected"));
  $("clgo").disabled = true;
  try {
    await chrome.browsingData.remove({ since: range ? Date.now() - range : 0 }, what);
    toast(T("Données effacées", "Data cleared"));
  } catch (e) { toast(T("Erreur : ", "Error: ") + e.message); }
  $("clgo").disabled = false;
};

// ---------- Raccourcis de recherche ----------
for (const [k, [name]] of Object.entries(BANGS)) {
  const kb = document.createElement("kbd"); kb.textContent = "!" + k;
  const sp = document.createElement("span"); sp.textContent = name;
  $("bangs").append(kb, sp);
}

// ---------- Mises à jour : tout se fait dans Halo (téléchargement GitHub, installation, redémarrage) ----------
async function showUpdate() {
  const { upd } = await chrome.storage.local.get("upd");
  const view = await updateView(upd), go = $("updGet");
  if (!view) { $("updStatus").textContent = T(`Halo ${HALO_VERSION} est à jour`, `Halo ${HALO_VERSION} is up to date`); go.hidden = true; return; }
  $("updStatus").textContent = view.text;
  go.hidden = !view.action; go.disabled = false;
  if (!view.action) return;
  go.textContent = view.label;
  go.onclick = async () => {
    if (view.action === "lien") return chrome.tabs.create({ url: (upd && upd.url) || RELEASES_PAGE });
    go.disabled = true;
    if (view.action === "relancer") return restartHalo();
    await startUpdate(view.v);
  };
}
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && UPDATE_KEYS.some(k => k in c)) showUpdate(); });
$("updCheck").checked = await updatesEnabled();
$("updCheck").onchange = e => { chrome.storage.local.set({ updCheck: e.target.checked }); toast(T("Enregistré", "Saved")); };
showUpdate();
$("updNow").onclick = async () => {
  $("updNow").disabled = true;
  try { const u = await checkUpdate({ force: true }); await showUpdate(); if (!isNewer(u && u.latest)) toast(T("Halo est à jour", "Halo is up to date")); }
  catch { toast(T("Impossible de joindre GitHub", "Can't reach GitHub")); }
  $("updNow").disabled = false;
};

// ---------- Oublier les cookies à la fermeture (réglage « cookies de session » de Chromium) ----------
{
  const cs = chrome.contentSettings.cookies;
  const cur = await cs.get({ primaryUrl: "https://example.com/" }).catch(() => null);
  $("forgetCookies").checked = cur?.setting === "session_only";
  $("forgetCookies").onchange = async e => {
    try {
      if (e.target.checked) await cs.set({ primaryPattern: "<all_urls>", setting: "session_only" });
      else await cs.clear({});
      toast(e.target.checked ? T("Les cookies seront effacés à la fermeture", "Cookies will be cleared when Halo closes") : T("Enregistré", "Saved"));
    } catch (err) { toast(T("Erreur : ", "Error: ") + err.message); e.target.checked = !e.target.checked; }
  };
}

// ---------- Anti-empreinte ----------
$("antiFp").checked = (await chrome.storage.local.get({ antiFp: true })).antiFp !== false;
syncAntiFp();
$("antiFp").onchange = async e => {
  await chrome.storage.local.set({ antiFp: e.target.checked });
  await syncAntiFp();
  toast(e.target.checked ? T("Empreinte brouillée (pages à recharger)", "Fingerprint scrambled (reload pages)") : T("Enregistré (pages à recharger)", "Saved (reload pages)"));
};
