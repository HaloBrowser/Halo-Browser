// Global Privacy Control côté page (navigator.globalPrivacyControl), comme Brave
try {
  Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get() { return true; }, configurable: true, enumerable: true });
} catch {}
