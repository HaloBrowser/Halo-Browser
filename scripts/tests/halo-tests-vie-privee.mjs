// Tests des protections vie privée de Halo (1.0.4) : appelés par halo-tests.mjs
const BOUCLIERS = "imieocpgjlpfkejjgiopifjhndgfnhbd";

export default async function ({ open, result, run, sleep, CORE }) {
  // ---------- réglages par défaut (lus comme la page Paramètres les lit) ----------
  await run("Réglages vie privée par défaut", async () => {
    const p = await open("chrome://settings/"); await sleep(3000);
    const get = k => p.ev(`new Promise(r => chrome.settingsPrivate.getPref(${JSON.stringify(k)}, x => r(x ? x.value : "(absent)")))`);
    const v = {
      notifDiscretes: await get("profile.content_settings.enable_quiet_permission_ui.notifications"),
      dnsMode: await get("dns_over_https.mode"),
      topics: await get("privacy_sandbox.m1.topics_enabled"),
      encheresPub: await get("privacy_sandbox.m1.fledge_enabled"),
      mesurePub: await get("privacy_sandbox.m1.ad_measurement_enabled")
    };
    await p.close();
    const ok = v.notifDiscretes === true && v.dnsMode === "automatic" &&
      v.topics !== true && v.encheresPub !== true && v.mesurePub !== true;
    result("Réglages vie privée par défaut", ok, JSON.stringify(v));
    const q = await open(`chrome-extension://${CORE}/panel.html`); await sleep(1500);
    const webrtc = await q.ev(`chrome.privacy.network.webRTCIPHandlingPolicy.get({}).then(x => x.value)`);
    result("WebRTC sans fuite d'IP", webrtc === "default_public_interface_only", webrtc);
    // « Sites associés » (Patch 20 d) : réglage plus exposé nulle part dans cette version (abandonné par Google),
    // donc pas de test possible ; le patch reste par sécurité.
    await q.close();
  });

  // ---------- DNS chiffré via Quad9 (page de test de Quad9) ----------
  await run("DNS chiffré (Quad9)", async () => {
    const p = await open(); await p.go("https://on.quad9.net/", 5000);
    const t = await p.ev(`document.body.innerText.replace(/\\s+/g, " ").slice(0, 200)`);
    // Si Windows a une config réseau que Chromium ne gère pas (VPN, AdGuard, plusieurs cartes réseau…),
    // Chromium laisse Windows résoudre les noms : pas de DNS chiffré possible, comme dans Chrome.
    const yes = /\bYES\b/i.test(t) && !/\bNO\b/.test(t.slice(0, 40));
    result("DNS chiffré (Quad9)", yes, yes ? t.slice(0, 80) : "Quad9 non utilisé sur ce PC (config réseau Windows non gérée par Chromium ?) : " + t.slice(0, 60), !yes);
    await p.close();
  });

  // ---------- pub intégrée à Chrome : Topics indisponible ----------
  await run("Topics (pub Chrome) coupé", async () => {
    const p = await open(); await p.go("https://www.wikipedia.org/", 3000);
    const r = await p.ev(`(async () => { if (!("browsingTopics" in document)) return "absent";
      try { const t = await document.browsingTopics(); return "réponse : " + JSON.stringify(t); } catch (e) { return "refusé : " + e.message; } })()`);
    result("Topics (pub Chrome) coupé", r === "absent" || r.startsWith("refusé") || r === "réponse : []", r);
    await p.close();
  });

  // ---------- listes « gênes » du Bouclier ----------
  await run("Listes bandeaux cookies / Google", async () => {
    const p = await open(`chrome-extension://${BOUCLIERS}/dashboard.html`); await sleep(2500);
    const ids = await p.ev(`chrome.declarativeNetRequest.getEnabledRulesets()`);
    const need = ["annoyances-cookies", "annoyances-others", "annoyances-notifications"];
    const miss = need.filter(i => !ids.includes(i));
    result("Listes bandeaux cookies / Google", miss.length === 0, miss.length ? "manquantes : " + miss.join(", ") : need.join(", ") + " actives");
    await p.close();
  });

  // ---------- anti-empreinte ----------
  const FP = `(async () => {
    const c = document.createElement("canvas"); c.width = 220; c.height = 40;
    const x = c.getContext("2d"); x.textBaseline = "top"; x.font = "16px Arial"; x.fillStyle = "#f60"; x.fillRect(100, 1, 62, 20);
    x.fillStyle = "#069"; x.fillText("Halo empreinte 😃", 2, 15); x.fillStyle = "rgba(102,204,0,0.7)"; x.fillText("Halo empreinte 😃", 4, 17);
    const a = c.toDataURL(), b = c.toDataURL();
    const h = s => { let v = 0; for (let i = 0; i < s.length; i++) v = (Math.imul(v, 31) + s.charCodeAt(i)) | 0; return (v >>> 0).toString(16); };
    let audio = null;
    try {
      const ctx = new OfflineAudioContext(1, 5000, 44100), o = ctx.createOscillator(), comp = ctx.createDynamicsCompressor();
      o.type = "triangle"; o.frequency.value = 10000; o.connect(comp); comp.connect(ctx.destination); o.start(0);
      const buf = await ctx.startRendering(), d = buf.getChannelData(0); let s = 0; for (let i = 4500; i < 5000; i++) s += Math.abs(d[i]); audio = s.toString();
    } catch (e) { audio = "erreur"; }
    return { canvas: h(a), stableDansLaPage: a === b, audio, natif: HTMLCanvasElement.prototype.toDataURL.toString().includes("[native code]") };
  })()`;
  await run("Anti-empreinte", async () => {
    const p = await open();
    await p.go("https://www.wikipedia.org/", 3000); const a = await p.ev(FP);
    await p.go("https://www.wikipedia.org/", 3000); const b = await p.ev(FP);
    result("Anti-empreinte : empreinte qui change", a.canvas !== b.canvas && a.audio !== b.audio && a.stableDansLaPage && b.natif,
      `canvas ${a.canvas}→${b.canvas}, audio ${String(a.audio).slice(0, 10)}→${String(b.audio).slice(0, 10)}, stable dans la page=${a.stableDansLaPage}, natif=${b.natif}`);
    // pas de brouillage sur Google (connexion, captchas)
    await p.go("https://www.google.com/", 3000); const g1 = await p.ev(FP);
    await p.go("https://www.google.com/", 3000); const g2 = await p.ev(FP);
    result("Anti-empreinte : Google exclu", g1.canvas === g2.canvas, `canvas ${g1.canvas}→${g2.canvas}`);
    // interrupteur des Réglages
    const q = await open(`chrome-extension://${CORE}/panel.html`); await sleep(1500);
    await q.ev(`(document.getElementById("antiFp").checked = false, document.getElementById("antiFp").dispatchEvent(new Event("change")), new Promise(r => setTimeout(r, 1500)))`);
    await p.go("https://www.wikipedia.org/", 3000); const o1 = await p.ev(FP);
    await p.go("https://www.wikipedia.org/", 3000); const o2 = await p.ev(FP);
    await q.ev(`(document.getElementById("antiFp").checked = true, document.getElementById("antiFp").dispatchEvent(new Event("change")), new Promise(r => setTimeout(r, 1500)))`);
    await p.go("https://www.wikipedia.org/", 3000); const n1 = await p.ev(FP);
    result("Anti-empreinte : interrupteur", o1.canvas === o2.canvas && n1.canvas !== o2.canvas, `coupé : ${o1.canvas}=${o2.canvas} ; remis : ${n1.canvas}`);
    await q.close(); await p.close();
  });

  // ---------- oublier les cookies à la fermeture ----------
  await run("Oublier les cookies", async () => {
    const q = await open(`chrome-extension://${CORE}/panel.html`); await sleep(1500);
    const click = v => q.ev(`(document.getElementById("forgetCookies").checked = ${v}, document.getElementById("forgetCookies").dispatchEvent(new Event("change")), new Promise(r => setTimeout(r, 1200)))`);
    const state = () => q.ev(`chrome.contentSettings.cookies.get({ primaryUrl: "https://www.wikipedia.org/" }).then(x => x.setting)`);
    const avant = await state(); await click(true); const on = await state(); await click(false); const off = await state();
    result("Oublier les cookies", avant === "allow" && on === "session_only" && off === "allow", `${avant} → ${on} → ${off}`);
    await q.close();
  });
}
