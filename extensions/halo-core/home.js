// Page d'accueil de Halo - reprise de Halo 1.3.3 (home.html)
// Différences : sites les plus visités et saisie auto lus dans l'historique du navigateur,
// recherche avec le moteur choisi dans les paramètres, thème choisi ici (bouton palette).
import { bang, calc, THEMES, DEFAULT_SITES } from "./shields.js";
import { checkUpdate, updatesEnabled, startUpdate, restartHalo, updateView, RELEASES_PAGE } from "./update.js";
import { syncAntiFp } from "./antifp-reg.js";
syncAntiFp();

const $ = id => document.getElementById(id);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

// ---------- Thème ----------
function applyTheme(key) {
  const t = THEMES[key] || THEMES.neon, r = document.documentElement.style;
  for (const k of ["a1", "a2", "page", "fg", "glass"]) r.setProperty("--" + k, t[k]);
  document.querySelectorAll(".th").forEach(b => b.classList.toggle("on", b.dataset.k === key));
}
for (const [k, t] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.className = "th"; b.dataset.k = k;
  b.innerHTML = `<i style="background:linear-gradient(135deg,${t.a1},${t.a2})"></i>`;
  b.append(t.n);
  b.onclick = () => { chrome.storage.local.set({ theme: k }); applyTheme(k); $("themes").classList.remove("open"); };
  $("themes").appendChild(b);
}
$("themeBtn").onclick = e => { e.stopPropagation(); $("themes").classList.toggle("open"); };
document.addEventListener("click", e => { if (!$("themes").contains(e.target)) $("themes").classList.remove("open"); });
chrome.storage.local.get("theme").then(({ theme }) => applyTheme(theme || "neon"));
// thème changé ailleurs (Réglages Halo, autre onglet) : l'accueil suit tout de suite
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.theme) applyTheme(c.theme.newValue); });

// ---------- Horloge et salutation ----------
function tick() {
  const n = new Date(), h = n.getHours();
  $("clock").textContent = n.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  $("date").textContent = n.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  $("hello").textContent = h < 5 ? "Bonne nuit" : h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
}
tick(); setInterval(tick, 1000);

// ---------- Sites les plus visités ----------
async function tiles() {
  let top = [];
  try { top = (await chrome.topSites.get()).map(s => s.url); } catch {}
  const seen = new Set(), list = [];
  for (const u of [...top, ...DEFAULT_SITES]) {
    const h = host(u);
    // sites proposés par défaut par Chromium (Web Store…) : pas dans Halo
    if (!h || seen.has(h) || /(^|\.)chrome\.google\.com$|^chromewebstore\.google\.com$/.test(h)) continue;
    seen.add(h); list.push({ u, t: h });
    if (list.length === 8) break;
  }
  const box = $("sites"); box.innerHTML = "";
  for (const s of list) {
    const a = document.createElement("a"); a.className = "tile"; a.href = s.u; a.title = s.u;
    const fav = document.createElement("div"); fav.className = "fav";
    const img = new Image(); img.alt = "";
    // même source d'icônes que Halo 1.3.3 (lettre colorée si l'icône manque)
    img.src = "https://icons.duckduckgo.com/ip3/" + encodeURIComponent(s.t) + ".ico";
    img.onerror = () => { fav.className = "fav letter"; fav.textContent = (s.t[0] || "?").toUpperCase(); };
    fav.appendChild(img);
    const name = document.createElement("div"); name.className = "name";
    name.textContent = s.t.replace(/\.(com|org|net|fr|ch|tv|ai|io|app)$/, "");
    a.append(fav, name); box.appendChild(a);
  }
}
tiles();

// ---------- Saisie automatique : site visité au moins 2 fois complété dès la 1re lettre ----------
let ac = [];
chrome.history.search({ text: "", startTime: 0, maxResults: 3000 }).then(items => {
  const best = new Map();
  for (const it of items) {
    const h = host(it.url);
    if (!h || !/^https?:/.test(it.url)) continue;
    const cur = best.get(h) || { n: 0, url: new URL(it.url).origin };
    cur.n += it.visitCount || 0;
    best.set(h, cur);
  }
  ac = [...best].filter(([, v]) => v.n >= 2).sort((a, b) => b[1].n - a[1].n).map(([h, v]) => [h, v.url]);
}).catch(() => {});

let inline = null;
const bare = u => u.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
$("q").addEventListener("input", e => {
  const q = $("q"), v = q.value;
  const r = calc(v);
  $("calc").textContent = r != null ? "= " + r : "";
  inline = null;
  if (/^delete/.test(e.inputType || "") || e.isComposing || q.selectionStart !== v.length || !v || /\s/.test(v) || v.startsWith("!")) return;
  const core = bare(v).toLowerCase();
  const hit = core && !core.includes("/") && ac.find(([h]) => h.startsWith(core));
  if (!hit) return;
  q.value = v + hit[0].slice(core.length);
  q.setSelectionRange(v.length, q.value.length);
  inline = { full: q.value, url: hit[1], typed: v };
});
$("q").addEventListener("keydown", e => {
  if (e.key === "Escape" && inline) { $("q").value = inline.typed; inline = null; e.preventDefault(); }
});

// ---------- Recherche ----------
$("f").onsubmit = e => {
  e.preventDefault();
  const v = $("q").value.trim(); if (!v) return;
  if (inline && $("q").value === inline.full) { location.href = inline.url; return; }
  const r = calc(v);
  if (r != null) { navigator.clipboard.writeText(r).catch(() => {}); $("calc").textContent = "= " + r + "  (copié)"; return; }
  const b = bang(v);
  if (b) { location.href = b.url; return; }
  let u;
  if (/^(https?|file|about|chrome|view-source):/i.test(v)) u = v;
  else if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/.*)?$/i.test(v)) u = "http://" + v;
  else if (!/\s/.test(v) && /^[^\s/?#]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(v)) u = "https://" + v;
  if (u) { location.href = u; return; }
  // moteur de recherche choisi dans Paramètres > Moteur de recherche
  chrome.search.query({ text: v, disposition: "CURRENT_TAB" });
};

// ---------- Statistiques du bouclier (façon Brave) ----------
const BOUCLIERS_ID = "imieocpgjlpfkejjgiopifjhndgfnhbd";
const nf = (n, d = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const withUnit = (v, u, n) => `${v}<small>${n !== undefined && n < 2 ? u.replace(/s$/, "") : u}</small>`;
function fmtBytes(b) {
  const u = ["octets", "Ko", "Mo", "Go", "To"];
  let i = 0; while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
  return withUnit(nf(b, i < 2 ? 0 : 2), u[i]);
}
function fmtTime(ms) {
  const s = ms / 1000;
  if (s < 60) return withUnit(nf(Math.round(s)), "secondes", Math.round(s));
  if (s < 3600) return withUnit(nf(Math.round(s / 60)), "minutes", Math.round(s / 60));
  if (s < 86400) return withUnit(nf(s / 3600, 1), "heures", s / 3600);
  return withUnit(nf(s / 86400, 1), "jours", s / 86400);
}
async function stats() {
  let st = null;
  try { st = await chrome.runtime.sendMessage(BOUCLIERS_ID, { what: "haloStats" }); } catch {}
  if (!st) return;
  $("stBlocked").textContent = nf(st.blocked);
  $("stBytes").innerHTML = fmtBytes(st.bytes);
  $("stTime").innerHTML = fmtTime(st.ms);
  $("stats").hidden = false;
}
stats(); setInterval(stats, 5000);

// ---------- Nouvelle version de Halo : mise à jour dans Halo, sans passer par GitHub ----------
async function updateBanner() {
  if (!(await updatesEnabled())) return;
  const u = await checkUpdate();
  const view = await updateView(u);
  if (!view) { $("upd").hidden = true; return; }
  const { updLater } = await chrome.storage.local.get("updLater");
  if (view.kind === "dispo" && updLater && updLater.v === view.v && Date.now() < updLater.until) return;
  if (view.kind === "dispo") {
    const b = document.createElement("b"); b.textContent = "Halo " + view.v;
    $("updText").replaceChildren(b, " est disponible");
  } else $("updText").textContent = view.text;
  const go = $("updGo");
  go.hidden = !view.action;
  go.textContent = view.kind === "dispo" ? "Mettre à jour" : view.label || "";
  go.href = view.action === "lien" ? (u && u.url) || RELEASES_PAGE : "#";
  go.onclick = e => {
    if (view.action === "lien") return;
    e.preventDefault(); go.hidden = true;
    if (view.action === "relancer") restartHalo(); else startUpdate(view.v);
  };
  $("upd").hidden = false;
  $("updX").onclick = () => {
    chrome.storage.local.set({ updLater: { v: view.v, until: Date.now() + 3 * 24 * 3600 * 1000 } });
    $("upd").hidden = true;
  };
}
chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && ["majPending", "majStatus"].some(k => k in c)) updateBanner();
});
updateBanner();
