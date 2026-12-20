// Page d'accueil de Halo - reprise de Halo 1.3.3 (home.html)
// Différences : sites les plus visités et saisie auto lus dans l'historique du navigateur,
// recherche avec le moteur choisi dans les paramètres ; bouton palette : thème, fond d'écran, widgets.
import { bang, calc, THEMES, DEFAULT_SITES, themeOf, customKey } from "./shields.js";
import { checkUpdate, updatesEnabled, startUpdate, restartHalo, updateView, RELEASES_PAGE } from "./update.js";
import { syncAntiFp } from "./antifp-reg.js";
syncAntiFp();

const $ = id => document.getElementById(id);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

// ---------- Thème (bouton palette : menu « Personnaliser ») ----------
function applyTheme(key) {
  const t = themeOf(key), r = document.documentElement.style;
  for (const k of ["a1", "a2", "page", "fg", "glass"]) r.setProperty("--" + k, t[k]);
  const perso = /^c:/.test(key || "");
  document.querySelectorAll(".th").forEach(b => b.classList.toggle("on", !perso && b.dataset.k === key));
  $("thPerso").classList.toggle("on", perso);
  // « sur mesure » part des couleurs du thème actuel
  $("perso1").value = t.a1; $("perso2").value = t.a2;
}
for (const [k, t] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.className = "th"; b.dataset.k = k;
  b.innerHTML = `<i style="background:linear-gradient(135deg,${t.a1},${t.a2})"></i>`;
  b.append(t.n);
  b.onclick = () => { chrome.storage.local.set({ theme: k }); applyTheme(k); };
  $("thList").appendChild(b);
}
for (const id of ["perso1", "perso2"]) $(id).addEventListener("change", () => {
  const k = customKey($("perso1").value, $("perso2").value);
  chrome.storage.local.set({ theme: k }); applyTheme(k);
});
// deux menus en bas à droite : Personnaliser (thème, fond) et Widgets ; un seul ouvert à la fois
const MENUS = { themeBtn: "themes", widgetBtn: "widgetsMenu" };
for (const [btn, menu] of Object.entries(MENUS)) $(btn).onclick = e => {
  e.stopPropagation();
  const open = !$(menu).classList.contains("open");
  for (const m of Object.values(MENUS)) $(m).classList.remove("open");
  $(menu).classList.toggle("open", open);
};
document.addEventListener("click", e => {
  for (const m of Object.values(MENUS)) if (!$(m).contains(e.target)) $(m).classList.remove("open");
});
chrome.storage.local.get("theme").then(({ theme }) => applyTheme(theme || "neon"));
// thème changé ailleurs (Réglages Halo, autre onglet) : l'accueil suit tout de suite
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.theme) applyTheme(c.theme.newValue); });

// ---------- Réglages de l'accueil : fond d'écran et widgets ----------
const ACC_DEF = { fond: "aucun", flou: 0, sombre: 35, widgets: { stats: true, semaine: true, meteo: false, notes: false }, ville: null };
let acc = ACC_DEF;
const saveAcc = patch => { acc = { ...acc, ...patch }; chrome.storage.local.set({ accueil: acc }); renderAcc(); };

// Image du jour de Wikimédia Commons (via Wikipédia, sans cookie) ; gardée pour la journée
const today = () => new Date().toLocaleDateString("sv");   // AAAA-MM-JJ, heure locale
async function imageDuJour() {
  const { fondJour } = await chrome.storage.local.get("fondJour");
  if (fondJour && fondJour.date === today()) return fondJour;
  const d = today().split("-").join("/");
  const r = await fetch(`https://fr.wikipedia.org/api/rest_v1/feed/featured/${d}`, { credentials: "omit", referrerPolicy: "no-referrer" });
  const img = (await r.json()).image;
  if (!img || !img.thumbnail) throw new Error("pas d'image du jour");
  const clean = u => u.replace(/\?.*$/, "");
  // vignette 1920 px (taille standard de Wikimédia), sinon la vignette fournie
  const url = clean(img.thumbnail.source).replace(/\/\d+px-([^/]+)$/, "/1920px-$1");
  const credit = [img.description?.text, img.artist?.text, img.license?.type].filter(Boolean).join(" · ");
  const res = { date: today(), url, petit: clean(img.thumbnail.source), credit, page: img.file_page || "https://commons.wikimedia.org" };
  await chrome.storage.local.set({ fondJour: res });
  return res;
}
function showWall(url, fallback) {
  const im = new Image();
  im.onload = () => { $("wall").style.backgroundImage = `url("${url}")`; $("wall").classList.add("on"); document.body.classList.add("fond"); };
  im.onerror = () => fallback && showWall(fallback);
  im.src = url;
}
async function renderFond() {
  const w = $("wall"), cr = $("wallCredit");
  w.style.filter = acc.flou ? `blur(${acc.flou}px)` : "";
  w.style.setProperty("--sombre", acc.sombre);
  document.querySelectorAll("#fondSeg button").forEach(b => b.classList.toggle("on", b.dataset.f === acc.fond));
  $("flouRow").hidden = $("sombreRow").hidden = acc.fond === "aucun";
  cr.hidden = true;
  if (acc.fond === "aucun") { w.classList.remove("on"); document.body.classList.remove("fond"); return; }
  try {
    if (acc.fond === "photo") {
      const { fondPhoto } = await chrome.storage.local.get("fondPhoto");
      if (fondPhoto) showWall(fondPhoto); else $("fondFile").click();
    } else {
      const j = await imageDuJour();
      showWall(j.url, j.petit);
      cr.textContent = "Image du jour : " + j.credit; cr.href = j.page; cr.hidden = false;
    }
  } catch { w.classList.remove("on"); document.body.classList.remove("fond"); }
}
document.querySelectorAll("#fondSeg button").forEach(b => b.onclick = async () => {
  if (b.dataset.f === "photo") {
    // déjà une photo : on la remet ; sinon (ou 2e clic) on en choisit une
    const { fondPhoto } = await chrome.storage.local.get("fondPhoto");
    if (fondPhoto && acc.fond !== "photo") saveAcc({ fond: "photo" }); else $("fondFile").click();
    return;
  }
  saveAcc({ fond: b.dataset.f });
});
// ta photo : réduite à 2560 px max (JPEG) puis gardée dans Halo
$("fondFile").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const bmp = await createImageBitmap(f), k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: .86 });
  const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  await chrome.storage.local.set({ fondPhoto: data });
  e.target.value = "";
  saveAcc({ fond: "photo" });
};
$("flou").oninput = e => { $("wall").style.filter = +e.target.value ? `blur(${e.target.value}px)` : ""; };
$("flou").onchange = e => saveAcc({ flou: +e.target.value });
$("sombre").oninput = e => $("wall").style.setProperty("--sombre", e.target.value);
$("sombre").onchange = e => saveAcc({ sombre: +e.target.value });

// Météo (Open-Meteo : gratuit, sans compte ni traqueur ; seule la ville choisie est envoyée)
const METEO = [[0, "☀️", "Ciel dégagé"], [1, "🌤️", "Plutôt dégagé"], [2, "⛅", "Partiellement nuageux"], [3, "☁️", "Couvert"],
  [45, "🌫️", "Brouillard"], [48, "🌫️", "Brouillard givrant"], [51, "🌦️", "Bruine"], [56, "🌧️", "Bruine verglaçante"],
  [61, "🌧️", "Pluie faible"], [63, "🌧️", "Pluie"], [65, "🌧️", "Forte pluie"], [66, "🌧️", "Pluie verglaçante"],
  [71, "🌨️", "Neige faible"], [73, "🌨️", "Neige"], [75, "❄️", "Forte neige"], [77, "🌨️", "Grains de neige"],
  [80, "🌦️", "Averses"], [85, "🌨️", "Averses de neige"], [95, "⛈️", "Orage"], [96, "⛈️", "Orage et grêle"]];
const meteoDe = code => { let r = METEO[0]; for (const m of METEO) if (code >= m[0]) r = m; return r; };
async function renderMeteo() {
  const box = $("meteo");
  if (!acc.widgets.meteo || !acc.ville) { box.hidden = true; return; }
  const v = acc.ville;
  let { meteoCache: c } = await chrome.storage.local.get("meteoCache");
  if (!c || c.ville !== v.nom || Date.now() - c.at > 30 * 60 * 1000) {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${v.lat}&longitude=${v.lon}&current=temperature_2m,weather_code` +
        `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
      const j = await (await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" })).json();
      c = { at: Date.now(), ville: v.nom, t: j.current.temperature_2m, code: j.current.weather_code,
            max: j.daily.temperature_2m_max[0], min: j.daily.temperature_2m_min[0] };
      await chrome.storage.local.set({ meteoCache: c });
    } catch { if (!c) { box.hidden = true; return; } }
  }
  const [, ico, txt] = meteoDe(c.code), r = n => Math.round(n);
  box.innerHTML = `<span class="ico"></span><b></b><span class="det"><strong></strong><span></span><span></span></span>`;
  box.querySelector(".ico").textContent = ico;
  box.querySelector("b").textContent = r(c.t) + "°";
  const d = box.querySelectorAll(".det span");
  box.querySelector("strong").textContent = v.nom; d[0].textContent = txt; d[1].textContent = `max ${r(c.max)}° · min ${r(c.min)}°`;
  box.hidden = false;
}
$("ville").onchange = async e => {
  const nom = e.target.value.trim(); if (!nom) return;
  try {
    const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&name=${encodeURIComponent(nom)}`,
      { credentials: "omit", referrerPolicy: "no-referrer" })).json();
    const g = j.results && j.results[0];
    if (!g) { e.target.value = ""; e.target.placeholder = "Ville introuvable, réessaie"; return; }
    e.target.value = g.name;
    saveAcc({ ville: { nom: g.name, lat: g.latitude, lon: g.longitude } });
  } catch { e.target.placeholder = "Pas de connexion, réessaie"; e.target.value = ""; }
};

// Notes rapides (gardées dans Halo, sur ce PC)
let notesT = 0;
$("notesTxt").oninput = e => { clearTimeout(notesT); notesT = setTimeout(() => chrome.storage.local.set({ notes: e.target.value }), 400); };
chrome.storage.local.get("notes").then(({ notes }) => { $("notesTxt").value = notes || ""; });

document.querySelectorAll("[data-w]").forEach(c => c.onchange = () => saveAcc({ widgets: { ...acc.widgets, [c.dataset.w]: c.checked } }));
function renderAcc() {
  $("flou").value = acc.flou; $("sombre").value = acc.sombre;
  document.querySelectorAll("[data-w]").forEach(c => { c.checked = !!acc.widgets[c.dataset.w]; });
  $("ville").hidden = !acc.widgets.meteo;
  if (acc.ville && document.activeElement !== $("ville")) $("ville").value = acc.ville.nom;
  if (acc.widgets.meteo && !acc.ville) $("ville").focus();
  $("notes").hidden = !acc.widgets.notes;
  renderFond(); renderMeteo(); stats();
}
chrome.storage.local.get("accueil").then(({ accueil }) => {
  acc = { ...ACC_DEF, ...(accueil || {}), widgets: { ...ACC_DEF.widgets, ...((accueil || {}).widgets || {}) } };
  renderAcc();
});
setInterval(renderMeteo, 10 * 60 * 1000);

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
  if (!acc.widgets.stats) { $("stats").hidden = true; return; }
  let st = null;
  try { st = await chrome.runtime.sendMessage(BOUCLIERS_ID, { what: "haloStats" }); } catch {}
  if (!st) return;
  $("stBlocked").textContent = nf(st.blocked);
  $("stBytes").innerHTML = fmtBytes(st.bytes);
  $("stTime").innerHTML = fmtTime(st.ms);
  // graphique : pubs et traqueurs bloqués par jour (compteur « days » du bouclier, depuis Halo 1.0.9)
  const days = st.days || {};
  $("semaine").hidden = !acc.widgets.semaine;
  if (acc.widgets.semaine) {
    const jours = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
    const vals = jours.map(d => days[d.toLocaleDateString("sv")] || 0), max = Math.max(1, ...vals);
    $("semaine").querySelector(".bars").replaceChildren(...jours.map((d, i) => {
      const b = document.createElement("div"); b.className = "bar" + (i === 6 ? " auj" : "");
      b.title = `${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} : ${nf(vals[i])} bloqués`;
      const bar = document.createElement("i"); bar.style.height = `calc((100% - 18px) * ${(vals[i] / max).toFixed(3)})`;
      const l = document.createElement("em"); l.textContent = d.toLocaleDateString("fr-FR", { weekday: "narrow" });
      b.append(bar, l); return b;
    }));
  }
  $("stats").hidden = false;
}
setInterval(stats, 5000);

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
