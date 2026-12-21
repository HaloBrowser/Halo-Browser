// Fenêtre du bouclier Halo : compteur, autoriser / bloquer pubs et traqueurs site par site, niveau.
// Parle au moteur d'uBlock Origin Lite (js/background.js) avec ses messages habituels.
import { T } from "./halo-i18n.js";
const $ = id => document.getElementById(id);
const send = msg => chrome.runtime.sendMessage(msg).catch(() => undefined);
const body = document.body;

const HINT_ON = T("Pubs, traqueurs et pubs YouTube bloqués ici.", "Ads, trackers and YouTube ads blocked here.");
const HINT_OFF = T("Pubs et traqueurs autorisés sur ce site.", "Ads and trackers allowed on this site.");

let tab, host, level = 0, lastOn = 2;

function render() {
  const on = level > 0;
  body.classList.toggle("off", !on);
  $("toggle").checked = on;
  $("state").textContent = on ? T("Actif", "On") : T("Désactivé", "Off");
  $("hint").textContent = on ? HINT_ON : HINT_OFF;
  document.querySelectorAll("#levels button").forEach(b => b.classList.toggle("on", +b.dataset.l === level));
}

async function updateCount() {
  let n = "";
  try {
    const r = await chrome.declarativeNetRequest.getMatchedRules({ tabId: tab.id });
    n = r.rulesMatchedInfo.length;
  } catch {
    try { n = await chrome.action.getBadgeText({ tabId: tab.id }); } catch {}
  }
  $("count").textContent = String(n || 0);
}

async function setLevel(l) {
  if (!host || l === level) return;
  body.classList.add("busy");
  const before = level;
  const actual = await send({ what: "setFilteringMode", hostname: host, level: l });
  level = typeof actual === "number" ? actual : l;
  if (level > 0) lastOn = level;
  render();
  body.classList.remove("busy");
  if (level !== before) setTimeout(() => chrome.tabs.reload(tab.id), 350);   // recharge la page avec le nouveau réglage
}

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url;
  try {
    url = new URL(tab.url);
    const strict = chrome.runtime.getURL("/strictblock.");
    if (url.href.startsWith(strict)) url = new URL(url.hash.slice(1));
  } catch {}

  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname) {
    body.classList.add("nosite");
    $("site").textContent = T("Page du navigateur", "Browser page");
    $("av").textContent = "H";
    return;
  }
  host = url.hostname;
  const shown = host.replace(/^www\./, "");
  $("site").textContent = shown;
  $("av").textContent = shown[0].toUpperCase();

  const d = await send({ what: "popupPanelData", origin: url.origin, hostname: host });
  level = d && typeof d.level === "number" ? d.level : 2;
  const def = await send({ what: "getDefaultFilteringMode" });
  lastOn = level > 0 ? level : (def > 0 ? def : 2);
  render();
  updateCount();
}

$("toggle").onchange = e => setLevel(e.target.checked ? lastOn : 0);
document.querySelectorAll("#levels button").forEach(b => b.onclick = () => setLevel(+b.dataset.l));
$("settings").onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") }); window.close(); };

init().finally(() => body.classList.remove("loading"));
