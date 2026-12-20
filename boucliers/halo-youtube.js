// Halo — protection YouTube (complète les règles d'uBlock Origin Lite).
// Injecté dans la page YouTube (monde MAIN) au tout début du chargement,
// seulement si le Bouclier est en mode Normal ou Strict sur YouTube.
// 1. retire les pubs programmées des données de la vidéo, y compris quand on
//    enchaîne les vidéos sans recharger la page (requêtes /youtubei/v1/player…) ;
// 2. filet de sécurité : si une pub démarre quand même, elle est coupée,
//    avancée jusqu'à sa fin et « Passer » est cliqué.
(() => {
  'use strict';
  if (window.__haloYouTube) return;
  Object.defineProperty(window, '__haloYouTube', { value: true });

  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];

  const strip = o => {
    if (!o || typeof o !== 'object') return;
    for (const k of AD_KEYS) if (k in o) delete o[k];
  };
  const clean = r => {
    if (!r || typeof r !== 'object') return r;
    if (Array.isArray(r)) { for (const x of r) { if (x && typeof x === 'object') { strip(x.playerResponse); strip(x); } } return r; }
    strip(r);
    strip(r.playerResponse);
    strip(r.response && r.response.playerResponse);
    const pre = r.endpoint && r.endpoint.watchEndpoint && r.endpoint.watchEndpoint.unserializedPrefetchData;
    if (pre) strip(pre.playerResponse);
    return r;
  };
  const looksLikePlayer = r => r && typeof r === 'object' &&
    (Array.isArray(r) || 'adPlacements' in r || 'playerAds' in r || 'adSlots' in r || 'playerResponse' in r || 'endpoint' in r);

  // Données de la vidéo écrites dans la page à l'ouverture (var ytInitialPlayerResponse = {...}) :
  // pas de JSON.parse ici, donc on les nettoie au moment où la page les enregistre
  try {
    let initial;
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true, enumerable: true,
      get() { return initial; },
      set(v) { try { clean(v); } catch (e) {} initial = v; }
    });
  } catch (e) {}

  // JSON.parse : la plupart des réponses passent par là
  try {
    JSON.parse = new Proxy(JSON.parse, {
      apply(target, self, args) {
        const r = Reflect.apply(target, self, args);
        try { if (looksLikePlayer(r)) clean(r); } catch (e) {}
        return r;
      }
    });
  } catch (e) {}

  // fetch(...).json() : navigation interne entre vidéos
  try {
    const AD_URL = /\/youtubei\/v1\/(player|next|reel\/reel_item_watch|get_watch)/;
    Response.prototype.json = new Proxy(Response.prototype.json, {
      apply(target, self, args) {
        const p = Reflect.apply(target, self, args);
        let url = '';
        try { url = self.url || ''; } catch (e) {}
        if (!AD_URL.test(url)) return p;
        return p.then(r => { try { clean(r); } catch (e) {} return r; });
      }
    });
  } catch (e) {}

  // Encarts publicitaires de la page (vitrines boutique, pubs dans le fil, bannières)
  try {
    const css = document.createElement('style');
    css.textContent = 'ytd-merch-shelf-renderer,ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,' +
      'ytd-companion-slot-renderer,ytd-banner-promo-renderer,ytd-statement-banner-renderer,' +
      'ytd-promoted-sparkles-web-renderer,ytd-player-legacy-desktop-watch-ads-renderer,#player-ads,' +
      'ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer){display:none!important}';
    (document.head || document.documentElement).appendChild(css);
  } catch (e) {}

  // Filet de sécurité : pub en cours de lecture -> coupée, avancée, passée
  let mutedByHalo = false;
  const SKIP = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button';
  const tick = () => {
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return;
    const video = player.querySelector('video');
    const ad = player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting') ||
      !!player.querySelector('.ytp-ad-player-overlay-layout, .ytp-ad-player-overlay');
    if (ad && video) {
      if (!video.muted) { video.muted = true; mutedByHalo = true; }
      if (isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.25) {
        video.currentTime = video.duration - 0.1;
      }
      if (video.paused) video.play().catch(() => {});
      const skip = player.querySelector(SKIP);
      if (skip) skip.click();
    } else if (!ad && mutedByHalo && video) {
      video.muted = false; mutedByHalo = false;
    }
  };
  setInterval(tick, 200);
})();
