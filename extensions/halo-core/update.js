// Halo - « Nouvelle version disponible »
// Une fois par jour au plus, Halo lit le numéro de la dernière version publiée sur GitHub
// (page publique, sans cookie ni identifiant : rien d'autre n'est envoyé).
// Désactivable dans Réglages Halo > Mises à jour.
import { HALO_VERSION } from "./version.js";

export { HALO_VERSION };
export const RELEASES_PAGE = "https://github.com/HaloBrowser/Halo-Browser/releases";
const API = "https://api.github.com/repos/HaloBrowser/Halo-Browser/releases/latest";
const DAY = 24 * 3600 * 1000;

// "v1.0.10" -> [1, 0, 10] ; null si ce n'est pas un numéro de version
const parse = v => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || "").trim());
  return m ? m.slice(1).map(Number) : null;
};
export function isNewer(latest, current = HALO_VERSION) {
  const a = parse(latest), b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export async function updatesEnabled() {
  return (await chrome.storage.local.get({ updCheck: true })).updCheck !== false;
}

// Renvoie { latest, url, checked } (dernier résultat connu), en interrogeant GitHub si besoin.
export async function checkUpdate({ force = false } = {}) {
  const { upd } = await chrome.storage.local.get("upd");
  if (!force && upd && Date.now() - upd.checked < DAY) return upd;
  if (!force && !(await updatesEnabled())) return upd || null;
  try {
    const r = await fetch(API, {
      credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
      headers: { Accept: "application/vnd.github+json" }
    });
    if (!r.ok) throw new Error("GitHub " + r.status);
    const j = await r.json();
    const latest = parse(j.tag_name) ? String(j.tag_name).replace(/^v/, "") : null;
    // lien vers la Release, seulement s'il pointe bien vers le dépôt Halo
    const url = typeof j.html_url === "string" && j.html_url.startsWith(RELEASES_PAGE + "/") ? j.html_url : RELEASES_PAGE;
    const res = { latest, url, checked: Date.now() };
    await chrome.storage.local.set({ upd: res });
    return res;
  } catch (e) {
    // hors ligne ou GitHub indisponible : on réessaiera dans une heure
    const res = { ...(upd || {}), checked: Date.now() - DAY + 3600 * 1000 };
    await chrome.storage.local.set({ upd: res });
    if (force) throw e;
    return upd || null;
  }
}
