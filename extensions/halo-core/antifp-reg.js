// Halo - active ou retire l'anti-empreinte (antifp.js) selon le réglage « Brouiller mon empreinte ».
// Appelé par le service worker, l'accueil et les Réglages : la protection est toujours à jour,
// même si le service worker d'un ancien profil n'a pas encore été rechargé.
const ID = "halo-antifp";

// Sites où l'on ne brouille rien : connexion Google (sa détection de navigateur suspect)
// et vérifications « je ne suis pas un robot » (elles échoueraient).
export const ANTIFP_EXCLUDE = [
  "*://*.google.com/*", "*://*.google.fr/*", "*://*.youtube.com/*", "*://*.gstatic.com/*",
  "*://*.recaptcha.net/*", "*://*.hcaptcha.com/*", "*://challenges.cloudflare.com/*",
  "*://*.arkoselabs.com/*", "*://*.funcaptcha.com/*"
];

const wanted = () => ({
  id: ID, js: ["antifp.js"], matches: ["<all_urls>"], excludeMatches: ANTIFP_EXCLUDE,
  allFrames: true, matchOriginAsFallback: true, runAt: "document_start", world: "MAIN",
  persistAcrossSessions: true
});

export async function syncAntiFp() {
  try {
    const { antiFp = true } = await chrome.storage.local.get("antiFp");
    const [cur] = await chrome.scripting.getRegisteredContentScripts({ ids: [ID] });
    if (!antiFp) { if (cur) await chrome.scripting.unregisterContentScripts({ ids: [ID] }); return false; }
    const w = wanted();
    if (!cur) await chrome.scripting.registerContentScripts([w]);
    else if (JSON.stringify([...(cur.excludeMatches || [])].sort()) !== JSON.stringify([...w.excludeMatches].sort()) ||
             cur.world !== w.world || !cur.allFrames) {
      await chrome.scripting.updateContentScripts([w]);
    }
    return true;
  } catch (e) { console.warn("Halo : anti-empreinte :", e); return null; }
}
