// Halo - anti-empreinte numérique (version légère, inspirée de Brave)
// Les « empreintes » reconnaissent un appareil sans cookie en lisant ce que dessine la carte
// graphique (canvas, WebGL) ou ce que calcule la carte son (Web Audio). Halo y ajoute un bruit
// invisible, différent à chaque page : l'empreinte change à chaque visite et ne permet plus de
// suivre la personne. Les sites voient toujours la même image s'ils la relisent dans la page.
// Exécuté dans la page (monde MAIN) avant ses scripts ; désactivable dans Réglages Halo.
(() => {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const rng = s => () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const MAX_PIXELS = 1_000_000;   // grandes images (photos, éditeurs, jeux) : pas touchées
  const MAX_SAMPLES = 200_000;    // longs sons (musique) : pas touchés

  // Modifie de ±1 quelques pixels (1 sur 64 environ), toujours les mêmes pour une même taille
  // dans la page : relire la même image donne le même résultat.
  function noisePixels(data, w, h) {
    const n = (w * h) | 0;
    if (!n || n > MAX_PIXELS || data.length < n * 4) return;
    const r = rng(seed ^ Math.imul(w, 7919) ^ h);
    const count = Math.max(1, Math.min(4096, n >> 6));
    for (let i = 0; i < count; i++) {
      const p = Math.floor(r() * n) * 4, c = Math.floor(r() * 3), d = r() < 0.5 ? -1 : 1;
      if (data[p + 3] === 0) continue;   // pixel transparent : rien à brouiller
      const v = data[p + c] + d;
      data[p + c] = v < 0 ? 1 : v > 255 ? 254 : v;
    }
  }

  // Remplace une fonction par un Proxy : la page voit toujours une fonction « native ».
  function wrap(obj, name, make) {
    const d = obj && Object.getOwnPropertyDescriptor(obj, name);
    if (!d || typeof d.value !== "function") return;
    Object.defineProperty(obj, name, { ...d, value: new Proxy(d.value, { apply: make(d.value) }) });
  }
  function wrapGetter(obj, name, make) {
    const d = obj && Object.getOwnPropertyDescriptor(obj, name);
    if (!d || typeof d.get !== "function") return;
    Object.defineProperty(obj, name, { ...d, get: new Proxy(d.get, { apply: make(d.get) }) });
  }

  const done = new WeakSet();
  function protect(win) {
    if (!win || done.has(win)) return;
    done.add(win);
    const C2D = win.CanvasRenderingContext2D?.prototype;
    const getImageData = C2D?.getImageData, putImageData = C2D?.putImageData;
    const getContext = win.HTMLCanvasElement?.prototype.getContext;

    // ---- canvas 2D : lecture des pixels ----
    wrap(C2D, "getImageData", orig => (t, self, args) => {
      const img = Reflect.apply(orig, self, args);
      try { noisePixels(img.data, img.width, img.height); } catch {}
      return img;
    });
    // ---- canvas : export en image (toDataURL, toBlob) -> copie brouillée ----
    const noisyCopy = canvas => {
      const w = canvas.width, h = canvas.height;
      if (!w || !h || w * h > MAX_PIXELS) return null;
      const copy = win.document.createElement("canvas");
      copy.width = w; copy.height = h;
      const ctx = Reflect.apply(getContext, copy, ["2d"]);
      ctx.drawImage(canvas, 0, 0);
      const img = Reflect.apply(getImageData, ctx, [0, 0, w, h]);   // lève une erreur si l'image est « protégée » : on laisse alors l'original répondre
      noisePixels(img.data, w, h);
      Reflect.apply(putImageData, ctx, [img, 0, 0]);
      return copy;
    };
    for (const name of ["toDataURL", "toBlob"]) {
      wrap(win.HTMLCanvasElement?.prototype, name, orig => (t, self, args) => {
        let copy = null;
        try { if (self instanceof win.HTMLCanvasElement) copy = noisyCopy(self); } catch {}
        return Reflect.apply(orig, copy || self, args);
      });
    }
    // ---- OffscreenCanvas (dans la page) ----
    wrap(win.OffscreenCanvasRenderingContext2D?.prototype, "getImageData", orig => (t, self, args) => {
      const img = Reflect.apply(orig, self, args);
      try { noisePixels(img.data, img.width, img.height); } catch {}
      return img;
    });
    // ---- WebGL : lecture des pixels ----
    for (const G of [win.WebGLRenderingContext, win.WebGL2RenderingContext]) {
      wrap(G?.prototype, "readPixels", orig => (t, self, args) => {
        const res = Reflect.apply(orig, self, args);
        try {
          const [, , w, h, format, type, px] = args;
          if (px instanceof Uint8Array && format === self.RGBA && type === self.UNSIGNED_BYTE) noisePixels(px, w, h);
        } catch {}
        return res;
      });
    }
    // ---- Web Audio : son calculé par la carte son ----
    const audioDone = new WeakMap();
    wrap(win.AudioBuffer?.prototype, "getChannelData", orig => (t, self, args) => {
      const data = Reflect.apply(orig, self, args);
      try {
        if (data.length <= MAX_SAMPLES) {
          let set = audioDone.get(self);
          if (!set) audioDone.set(self, set = new Set());
          const ch = args[0] | 0;
          if (!set.has(ch)) {   // une seule fois par canal : relire donne le même résultat
            set.add(ch);
            const r = rng(seed ^ (ch + 1) * 104729);
            for (let i = 0; i < data.length; i++) data[i] *= 1 + (r() - 0.5) * 2e-7;
          }
        }
      } catch {}
      return data;
    });
    wrap(win.AnalyserNode?.prototype, "getFloatFrequencyData", orig => (t, self, args) => {
      const res = Reflect.apply(orig, self, args);
      try {
        const a = args[0], r = rng(seed ^ 0x51ed27);
        if (a && a.length <= MAX_SAMPLES) for (let i = 0; i < a.length; i++) a[i] += (r() - 0.5) * 1e-4;
      } catch {}
      return res;
    });
    // ---- nombre de cœurs du processeur : plafonné à 8 (valeur très courante) ----
    wrapGetter(win.Navigator?.prototype, "hardwareConcurrency", orig => (t, self, args) => {
      const v = Reflect.apply(orig, self, args);
      return typeof v === "number" && v > 8 ? 8 : v;
    });
    // ---- cadres (iframes) créés par la page : protégés aussi dès qu'on y accède ----
    for (const [proto, prop] of [[win.HTMLIFrameElement?.prototype, "contentWindow"], [win.HTMLFrameElement?.prototype, "contentWindow"]]) {
      wrapGetter(proto, prop, orig => (t, self, args) => {
        const w = Reflect.apply(orig, self, args);
        try { protect(w); } catch {}
        return w;
      });
    }
    for (const [proto, prop] of [[win.HTMLIFrameElement?.prototype, "contentDocument"], [win.HTMLFrameElement?.prototype, "contentDocument"]]) {
      wrapGetter(proto, prop, orig => (t, self, args) => {
        const d = Reflect.apply(orig, self, args);
        try { if (d) protect(d.defaultView); } catch {}
        return d;
      });
    }
  }
  protect(window);
})();
