// Halo - met la page en anglais si Halo n'est pas en français (même règle que i18n.js).
// Script classique, placé en fin de page : il s'exécute avant le premier affichage.
//   data-en="…"              texte anglais de l'élément (peut contenir <b>, <kbd>…)
//   data-en-placeholder="…"  data-en-title="…"  data-en-aria-label="…"
(() => {
  const ui = (self.chrome && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || navigator.language || "en";
  if (/^fr\b/i.test(ui)) return;
  document.documentElement.lang = "en";
  for (const el of document.querySelectorAll("[data-en]")) el.innerHTML = el.dataset.en;
  for (const a of ["placeholder", "title", "aria-label"]) {
    const key = "en" + a.replace(/(^|-)(\w)/g, (_, s, c) => c.toUpperCase());
    for (const el of document.querySelectorAll(`[data-en-${a}]`)) el.setAttribute(a, el.dataset[key]);
  }
})();
