// Halo - « Nouvelle version disponible »
// Une fois par jour au plus, Halo lit le numéro de la dernière version publiée sur GitHub
// (page publique, sans cookie ni identifiant : rien d'autre n'est envoyé).
// Désactivable dans Réglages Halo > Mises à jour.
import { HALO_VERSION } from "./version.js";
import { T } from "./i18n.js";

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

// ---------- Mise à jour dans Halo (Patch 22) ----------
// Le bouton écrit « haloCmd » ; le navigateur lance alors <dossier de Halo>\HaloMaj.exe --maj, qui
// télécharge la dernière Release GitHub, vérifie son empreinte SHA-256 et l'installe. Le navigateur
// écrit ensuite le code de sortie dans « majStatus » : 0 déjà installée, 10 installée, 11 une mise à
// jour tourne déjà, -1 HaloMaj.exe absent (Halo pas installé par Halo-setup.exe), autre : échec.
export async function startUpdate(v) {
  await chrome.storage.local.remove("majStatus");
  await chrome.storage.local.set({ majPending: { v, at: Date.now() } });
  await chrome.storage.local.set({ haloCmd: { c: "maj", at: Date.now() } });
}
// Mise à jour automatique (remplace la tâche Windows des versions 1.0.3 à 1.0.10) : quand Halo est
// ouvert et voit une nouvelle version, il l'installe en arrière-plan ; l'accueil et les Réglages
// proposent ensuite « Redémarrer Halo ». Une seule tentative par version et par jour.
export async function autoUpdate() {
  if (!(await updatesEnabled())) return;
  const u = await checkUpdate();
  if (!u || !isNewer(u.latest)) return;
  const { majPending: p, majStatus: s } = await chrome.storage.local.get(["majPending", "majStatus"]);
  if (s && s.code === -1 && Date.now() - s.at < 7 * DAY) return;   // Halo pas installé avec Halo-setup.exe
  if (p && p.v === u.latest) {
    if (s && s.at >= p.at && (s.code === 0 || s.code === 10)) return;   // déjà installée : reste à redémarrer
    if (Date.now() - p.at < DAY) return;                                // en cours, ou déjà essayé aujourd'hui
  }
  await startUpdate(u.latest);
}
export function restartHalo() {
  return chrome.storage.local.set({ haloCmd: { c: "relancer", at: Date.now() } });
}
// Ce qu'il faut afficher : { v, text, action: "maj" | "relancer" | "lien" | null, label, kind } ; null si à jour.
export async function updateView(u) {
  const { majPending: p, majStatus: s } = await chrome.storage.local.get(["majPending", "majStatus"]);
  const v = u && isNewer(u.latest) ? u.latest : p && isNewer(p.v) ? p.v : null;
  if (!v) return null;
  const ready = { v, text: T(`Halo ${v} est installée : redémarre Halo pour l'utiliser (tes onglets seront rouverts).`, `Halo ${v} is installed: restart Halo to use it (your tabs will reopen).`), action: "relancer", label: T("Redémarrer Halo", "Restart Halo"), kind: "pret" };
  if (p && p.v === v) {
    if (!s || s.at < p.at) {
      if (Date.now() - p.at < 30 * 60 * 1000)
        return { v, text: T(`Halo ${v} se télécharge et s'installe… (1 à 3 minutes, tu peux continuer à naviguer)`, `Halo ${v} is downloading and installing… (1 to 3 minutes, you can keep browsing)`), action: null, kind: "encours" };
    } else if (s.code === 0 || s.code === 10) return ready;
    else if (s.code === 11) return { v, text: T("Une mise à jour est déjà en cours. Réessaie dans quelques minutes.", "An update is already running. Try again in a few minutes."), action: "maj", label: T("Réessayer", "Try again"), kind: "erreur" };
    else if (s.code === -1) return { v, text: T(`Halo ${v} est disponible. La mise à jour dans Halo marche seulement si Halo a été installé avec Halo-setup.exe.`, `Halo ${v} is available. Updating from inside Halo only works if Halo was installed with Halo-setup.exe.`), action: "lien", label: T(`Télécharger Halo ${v}`, `Download Halo ${v}`), kind: "lien" };
    else return { v, text: T(`La mise à jour vers Halo ${v} a échoué (code ${s.code}). Vérifie ta connexion et réessaie.`, `The update to Halo ${v} failed (code ${s.code}). Check your connection and try again.`), action: "maj", label: T("Réessayer", "Try again"), kind: "erreur" };
  }
  return { v, text: T(`Halo ${v} est disponible (tu as la ${HALO_VERSION}).`, `Halo ${v} is available (you have ${HALO_VERSION}).`), action: "maj", label: T(`Mettre à jour vers Halo ${v}`, `Update to Halo ${v}`), kind: "dispo" };
}
export const UPDATE_KEYS = ["upd", "majPending", "majStatus"];
