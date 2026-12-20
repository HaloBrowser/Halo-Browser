// Boucliers Halo - statistiques pour la page d'accueil (façon Brave)
// Compte les requêtes vraiment bloquées ou neutralisées par le moteur (règles "block" et "redirect"),
// estime la bande passante et le temps économisés, et les donne à la page d'accueil Halo.

const HALO_CORE_ID = "miefahhbeccjbcphkajpnohlhmecagdm";
const KEY = "haloStats";
const dnr = chrome.declarativeNetRequest;

// Taille moyenne estimée d'une ressource bloquée, par type (octets)
const SIZE = {
  script: 30000, sub_frame: 50000, image: 15000, media: 100000, font: 30000, stylesheet: 10000,
  xmlhttprequest: 3000, ping: 300, csp_report: 300, websocket: 1000, object: 20000, other: 5000,
};
const MS_PER_BLOCK = 50; // temps de chargement évité par requête bloquée

// Type d'action de chaque règle, chargé au besoin (liste par liste)
const actions = new Map(); // rulesetId -> Map(ruleId -> type)
const loading = new Map();
const paths = new Map(
  (chrome.runtime.getManifest().declarative_net_request?.rule_resources || []).map(r => [r.id, r.path])
);
async function loadRuleset(id) {
  let rules = [];
  try {
    if (id === dnr.DYNAMIC_RULESET_ID) rules = await dnr.getDynamicRules();
    else if (id === dnr.SESSION_RULESET_ID) rules = await dnr.getSessionRules();
    else if (paths.has(id)) rules = await (await fetch(paths.get(id))).json();
  } catch {}
  const m = new Map();
  for (const r of rules) m.set(r.id, r.action?.type);
  actions.set(id, m);
  // les règles dynamiques changent : on les relit de temps en temps
  if (id === dnr.DYNAMIC_RULESET_ID || id === dnr.SESSION_RULESET_ID) {
    setTimeout(() => actions.delete(id), 60000);
  }
  return m;
}
function actionOf(rulesetId, ruleId) {
  const m = actions.get(rulesetId);
  if (m) return Promise.resolve(m.get(ruleId));
  if (!loading.has(rulesetId)) {
    loading.set(rulesetId, loadRuleset(rulesetId).finally(() => loading.delete(rulesetId)));
  }
  return loading.get(rulesetId).then(x => x.get(ruleId));
}

// Compteurs en attente d'enregistrement
let pending = { blocked: 0, bytes: 0, ms: 0 };
let timer = 0;
async function flush() {
  clearTimeout(timer); timer = 0;
  const add = pending;
  pending = { blocked: 0, bytes: 0, ms: 0 };
  const cur = (await chrome.storage.local.get(KEY))[KEY] || { blocked: 0, bytes: 0, ms: 0, since: Date.now() };
  if (add.blocked) {
    cur.blocked += add.blocked; cur.bytes += add.bytes; cur.ms += add.ms;
    // par jour (graphique de la semaine sur l'accueil) : 14 derniers jours gardés
    const d = new Date().toLocaleDateString("sv");
    cur.days = cur.days || {};
    cur.days[d] = (cur.days[d] || 0) + add.blocked;
    for (const k of Object.keys(cur.days).sort().slice(0, -14)) delete cur.days[k];
    await chrome.storage.local.set({ [KEY]: cur });
  }
  return cur;
}

dnr.onRuleMatchedDebug?.addListener(async ({ request, rule }) => {
  if (request.type === "main_frame") return;
  const type = await actionOf(rule.rulesetId, rule.ruleId);
  if (type !== "block" && type !== "redirect") return;
  pending.blocked += 1;
  pending.bytes += SIZE[request.type] ?? SIZE.other;
  pending.ms += MS_PER_BLOCK;
  if (!timer) timer = setTimeout(flush, 1500);
});

// Demande de la page d'accueil Halo
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (sender.id !== HALO_CORE_ID || msg?.what !== "haloStats") return;
  flush().then(sendResponse, () => sendResponse(null));
  return true;
});
