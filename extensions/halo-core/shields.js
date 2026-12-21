// Boucliers Halo - repris de Halo 1.3.3 (shields.js), partagés par l'accueil et le service worker
import { FR, T } from "./i18n.js";

// Paramètres de pistage retirés des liens (comme le "query filtering" de Brave)
export const TRACK = [
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "utm_name", "utm_reader", "utm_social", "utm_brand",
  "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "twclid", "ttclid", "li_fat_id", "igshid", "igsh",
  "mc_cid", "mc_eid", "_hsenc", "_hsmi", "__hssc", "__hstc", "__hsfp", "hsctatracking", "mkt_tok", "oly_anon_id", "oly_enc_id",
  "vero_conv", "vero_id", "wickedid", "rb_clickid", "s_cid", "ml_subscriber", "ml_subscriber_hash", "_openstat", "ck_subscriber_id",
  "srsltid", "epik", "pk_campaign", "pk_kwd", "piwik_campaign", "piwik_kwd", "matomo_campaign", "ef_id", "trk_contact", "trk_msg"
];

// Raccourcis de recherche ("!yt chat" ou "chat !yt")
export const BANGS = {
  g: ["Google", "https://www.google.com/search?q="],
  yt: ["YouTube", "https://www.youtube.com/results?search_query="],
  w: [T("Wikipédia", "Wikipedia"), `https://${T("fr", "en")}.wikipedia.org/w/index.php?search=`],
  ...(FR ? { wen: ["Wikipedia (EN)", "https://en.wikipedia.org/w/index.php?search="] } : {}),
  gh: ["GitHub", "https://github.com/search?q="],
  r: ["Reddit", "https://www.reddit.com/search/?q="],
  a: ["Amazon", T("https://www.amazon.fr/s?k=", "https://www.amazon.com/s?k=")],
  ddg: ["DuckDuckGo", "https://duckduckgo.com/?q="],
  b: ["Bing", "https://www.bing.com/search?q="],
  br: ["Brave Search", "https://search.brave.com/search?q="],
  t: ["Twitch", "https://www.twitch.tv/search?term="],
  m: ["Google Maps", "https://www.google.com/maps/search/"],
  i: ["Google Images", "https://www.google.com/search?tbm=isch&q="],
  tr: [T("Google Traduction", "Google Translate"), `https://translate.google.com/?sl=auto&tl=${T("fr", "en")}&text=`],
  p: ["Perplexity", "https://www.perplexity.ai/search?q="],
  c: ["Claude", "https://claude.ai/new?q="],
  x: ["X / Twitter", "https://x.com/search?q="],
  s: ["Steam", "https://store.steampowered.com/search/?term="],
  npm: ["npm", "https://www.npmjs.com/search?q="],
  mdn: ["MDN", `https://developer.mozilla.org/${T("fr", "en-US")}/search?q=`]
};

export function bang(text) {
  const t = (text || "").trim();
  const m = t.match(/^!([a-z]+)\s+(.+)$/i) || t.match(/^(.+?)\s+!([a-z]+)$/i);
  if (!m) return null;
  const [key, q] = t.startsWith("!") ? [m[1], m[2]] : [m[2], m[1]];
  const b = BANGS[key.toLowerCase()];
  return b ? { name: b[0], url: b[1] + encodeURIComponent(q.trim()), q: q.trim() } : null;
}

// Calculatrice : uniquement chiffres et opérateurs. Petit analyseur maison
// (eval / Function sont interdits dans les extensions).
export function calc(text) {
  let t = (text || "").trim().replace(/^=/, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, ".").replace(/\^/g, "**");
  if (!/^[\d\s+\-*/().%]+$/.test(t) || !/\d/.test(t) || !/[+\-*/%]/.test(t.replace(/^-/, "")) || t.length > 80) return null;
  const tok = t.match(/\d+(?:\.\d+)?|\*\*|[+\-*/()%]/g) || [];
  let i = 0;
  const peek = () => tok[i], next = () => tok[i++];
  function prim() {
    const x = next();
    if (x === "(") { const v = expr(); if (next() !== ")") throw 0; return v; }
    if (x === "-") return -unary();
    if (x === "+") return unary();
    if (x == null || isNaN(x)) throw 0;
    let v = parseFloat(x);
    if (peek() === "%") { next(); v /= 100; }
    return v;
  }
  function unary() { return prim(); }
  function pow() { const b = unary(); if (peek() === "**") { next(); return b ** pow(); } return b; }
  function term() {
    let v = pow();
    while (peek() === "*" || peek() === "/") v = next() === "*" ? v * pow() : v / pow();
    return v;
  }
  function expr() {
    let v = term();
    while (peek() === "+" || peek() === "-") v = next() === "+" ? v + term() : v - term();
    return v;
  }
  try {
    const v = expr();
    if (i !== tok.length || typeof v !== "number" || !isFinite(v)) return null;
    return FR ? String(Math.round(v * 1e10) / 1e10).replace(".", ",") : String(Math.round(v * 1e10) / 1e10);
  } catch { return null; }
}

// Thèmes de Halo 1.3.3 (page d'accueil)
export const THEMES = {
  neon:   { n: T("Néon violet", "Neon purple"), a1: "#7c5cff", a2: "#00e5ff", fg: "#ffffff", glass: "rgba(255,255,255,.08)", page: "#0d0b1e", bg1: "rgba(40,20,80,.92)", bg2: "rgba(10,20,50,.92)", inp: "rgba(0,0,0,.35)" },
  rouge:  { n: T("Cyber rouge", "Cyber red"), a1: "#ff2d55", a2: "#ff9f0a", fg: "#f5eaea", glass: "rgba(255,255,255,.08)", page: "#14070a", bg1: "rgba(60,10,25,.92)", bg2: "rgba(20,6,10,.95)", inp: "rgba(0,0,0,.4)" },
  ocean:  { n: T("Océan", "Ocean"), a1: "#0a84ff", a2: "#30d5c8", fg: "#e6f2ff", glass: "rgba(255,255,255,.08)", page: "#06141f", bg1: "rgba(6,40,70,.92)", bg2: "rgba(4,16,31,.95)", inp: "rgba(0,0,0,.35)" },
  foret:  { n: T("Forêt", "Forest"), a1: "#34c759", a2: "#a3e635", fg: "#e8f5ec", glass: "rgba(255,255,255,.08)", page: "#07130c", bg1: "rgba(13,42,26,.92)", bg2: "rgba(7,19,12,.95)", inp: "rgba(0,0,0,.35)" },
  sunset: { n: T("Sunset rose", "Pink sunset"), a1: "#ff5fa2", a2: "#ffb86c", fg: "#fbeaf3", glass: "rgba(255,255,255,.09)", page: "#1a0a1f", bg1: "rgba(58,16,48,.92)", bg2: "rgba(31,10,37,.95)", inp: "rgba(0,0,0,.35)" },
  noir:   { n: T("Noir minimal", "Pure black"), a1: "#8a8a8a", a2: "#dddddd", fg: "#eeeeee", glass: "rgba(255,255,255,.07)", page: "#0a0a0a", bg1: "rgba(24,24,24,.98)", bg2: "rgba(10,10,10,.98)", inp: "rgba(255,255,255,.07)" },
  clair:  { n: T("Clair", "Light"), a1: "#5b5bd6", a2: "#0ea5e9", fg: "#1b1b2f", glass: "rgba(0,0,0,.07)", page: "#ffffff", bg1: "rgba(244,244,251,.98)", bg2: "rgba(228,231,245,.98)", inp: "rgba(255,255,255,.85)" }
};

// Thème sur mesure : clé « c:RRGGBB:RRGGBB » (2 couleurs). Toujours sombre ; le navigateur calcule
// la barre du haut avec les mêmes formules (Patch 13, chrome_color_mixers.cc).
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
export const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const rgba = (h, a) => `rgba(${hex(h).join(",")},${a})`;
export const customKey = (a1, a2) => `c:${a1.slice(1)}:${a2.slice(1)}`.toLowerCase();
export function themeOf(key) {
  if (THEMES[key]) return THEMES[key];
  const m = /^c:([0-9a-f]{6}):([0-9a-f]{6})$/i.exec(key || "");
  if (!m) return THEMES.neon;
  const a1 = "#" + m[1].toLowerCase(), a2 = "#" + m[2].toLowerCase();
  const page = mixHex("#0b0b12", a1, .07);
  return { n: T("Sur mesure", "Custom"), a1, a2, fg: mixHex("#f2f2f7", a1, .06), glass: "rgba(255,255,255,.08)", page,
           bg1: rgba(mixHex(page, a1, .22), .92), bg2: rgba(mixHex(page, a1, .06), .95), inp: "rgba(0,0,0,.35)" };
}

export const DEFAULT_SITES = [
  "https://www.youtube.com", "https://claude.ai", "https://www.perplexity.ai", "https://github.com",
  "https://discord.com/app", T("https://fr.wikipedia.org", "https://en.wikipedia.org"), "https://www.reddit.com", "https://www.twitch.tv"
];
