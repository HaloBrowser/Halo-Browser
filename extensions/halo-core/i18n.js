// Halo - langue des pages de Halo : français si Halo est en français, anglais sinon.
// La langue de Halo suit celle de Windows ; on peut la changer dans Paramètres > Langues.
// Dans le code : T("texte français", "English text"). Dans les pages : attribut data-en (langue.js).
const ui = (globalThis.chrome && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || navigator.language || "en";
export const FR = /^fr\b/i.test(ui);
export const LANG = FR ? "fr" : "en";
// dates et nombres : à la française, ou selon l'anglais choisi (en-GB, en-US…)
export const LOCALE = FR ? "fr-FR" : /^en\b/i.test(ui) ? ui : "en-US";
export const T = (fr, en) => (FR ? fr : en);
