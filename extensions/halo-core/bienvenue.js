// Écran de bienvenue de Halo : thème, import depuis un autre navigateur, navigateur par défaut.
// Ouvert au premier lancement (background.js) ; « bienvenue.html#importer » ouvre directement l'import.
import { THEMES, themeOf, customKey } from "./shields.js";

const $ = id => document.getElementById(id);
const importSeul = location.hash === "#importer";
let step = importSeul ? 2 : 1;

// ---------- commandes envoyées au navigateur (Patch 22/23) : clé « haloCmd », résultat dans `key` ----------
function commande(c, a, key, delai = 120000) {
  return new Promise(async (ok, ko) => {
    await chrome.storage.local.remove(key);
    const l = (ch, area) => {
      if (area !== "local" || !ch[key] || !ch[key].newValue) return;
      chrome.storage.onChanged.removeListener(l); clearTimeout(t); ok(ch[key].newValue);
    };
    const t = setTimeout(() => { chrome.storage.onChanged.removeListener(l); ko(new Error("délai")); }, delai);
    chrome.storage.onChanged.addListener(l);
    await chrome.storage.local.set({ haloCmd: { c, a: a || "", at: Date.now() } });
  });
}

// ---------- étapes ----------
function show(n) {
  step = n;
  document.querySelectorAll(".step").forEach(s => { s.hidden = s.id !== "s" + n; });
  document.querySelectorAll("#dots i").forEach((d, i) => { d.className = i + 1 === n ? "on" : i + 1 < n ? "done" : ""; });
  if (n === 2) chargerNavs();
}
document.querySelectorAll("[data-next]").forEach(b => b.onclick = () => {
  if (importSeul) return fermer();
  show(step + 1);
});
async function fermer() {
  await chrome.storage.local.set({ bienvenue: true });
  const tab = await chrome.tabs.getCurrent();
  if (importSeul) chrome.tabs.remove(tab.id);
  else chrome.tabs.update(tab.id, { url: "chrome://newtab/" });
}
$("fin").onclick = fermer;
$("defaut").onclick = () => chrome.tabs.create({ url: "chrome://settings/defaultBrowser" });
if (importSeul) {
  $("dots").hidden = true;
  document.querySelectorAll("#s2 [data-next]").forEach(b => { b.textContent = "Fermer"; });
  $("s2next").hidden = true;
}

// ---------- 1. thème ----------
function applyTheme(key) {
  const t = themeOf(key), r = document.documentElement.style;
  for (const k of ["a1", "a2", "page", "fg", "glass"]) r.setProperty("--" + k, t[k]);
  const perso = /^c:/.test(key || "");
  document.querySelectorAll(".th").forEach(b => b.classList.toggle("on", !perso && b.dataset.k === key));
  $("perso").classList.toggle("on", perso);
  // « sur mesure » part des couleurs du thème actuel
  $("perso1").value = t.a1; $("perso2").value = t.a2;
}
const choisir = k => { chrome.storage.local.set({ theme: k }); applyTheme(k); };
for (const [k, t] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.className = "th"; b.dataset.k = k;
  b.innerHTML = `<i style="background:linear-gradient(135deg,${t.a1},${t.a2})"></i>`;
  b.append(t.n);
  b.onclick = () => choisir(k);
  $("themes").appendChild(b);
}
for (const id of ["perso1", "perso2"]) $(id).addEventListener("change", () => choisir(customKey($("perso1").value, $("perso2").value)));
chrome.storage.local.get("theme").then(({ theme }) => applyTheme(theme || "neon"));
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.theme) applyTheme(c.theme.newValue); });

// ---------- 2. import ----------
const COULEURS = { chrome: "#4285f4", edge: "#0c8ce9", brave: "#fb542b", vivaldi: "#ef3939", opera: "#ff1b2d", operagx: "#fa1e4e" };
let charge = false;
async function chargerNavs() {
  if (charge) return; charge = true;
  const box = $("navs");
  let liste;
  try { liste = await commande("importListe", "", "importListe", 30000); }
  catch { box.innerHTML = `<p class="wait">Cette version de Halo ne sait pas encore importer.</p>`; return; }
  const navs = liste.navs || [];
  if (!navs.length) { box.innerHTML = `<p class="wait">Aucun autre navigateur trouvé sur ce PC.</p>`; return; }
  box.replaceChildren(...navs.map(n => {
    const row = document.createElement("div"); row.className = "nav";
    const ic = document.createElement("span"); ic.className = "ic";
    const key = n.id.split("|")[0]; ic.style.background = COULEURS[key] || "var(--a1)"; ic.textContent = n.nav[0];
    const tx = document.createElement("span"); tx.className = "tx";
    const b = document.createElement("b"); b.textContent = n.nav + (n.profil && navs.filter(x => x.nav === n.nav).length > 1 ? " · " + n.profil : "");
    const d = document.createElement("span");
    d.textContent = [n.favoris ? `${n.favoris} favori${n.favoris > 1 ? "s" : ""}` : "pas de favoris", n.historique ? "historique" : ""].filter(Boolean).join(" + ");
    tx.append(b, d);
    const go = document.createElement("button"); go.textContent = "Importer";
    let histSeul = false;   // 2e essai : seulement l'historique (les favoris sont déjà là)
    go.onclick = async () => {
      go.disabled = true; go.textContent = "Import…";
      try {
        const r = await commande("import", n.id + (histSeul ? "|h" : ""), "importRes");
        if (!r.ok) throw new Error("import");
        row.classList.add("ok"); go.textContent = "Importé ✓";
        const parts = [];
        if (r.favoris) parts.push(`${r.favoris} favori${r.favoris > 1 ? "s" : ""} (barre de favoris, dossier « Importé de ${r.nav} »)`);
        if (r.historique) parts.push(`${r.historique} pages d'historique`);
        d.textContent = parts.length ? parts.join(" et ") + " importés" : "Rien à importer";
        if (r.historiqueVerrouille) {
          $("importNote").innerHTML = "";
          const bb = document.createElement("b"); bb.textContent = r.nav;
          $("importNote").append("L'historique n'a pas pu être lu car ", bb, " est ouvert. Ferme-le complètement, puis clique sur « Historique » (les favoris ne seront pas doublés).");
          go.disabled = false; go.textContent = "Historique"; histSeul = true;
        } else $("importNote").textContent = "";
        if (!importSeul) $("s2next").hidden = false;
        document.querySelector("#s2 .skip").hidden = !importSeul;
      } catch {
        go.disabled = false; go.textContent = "Réessayer";
        d.textContent = "L'import a échoué. Ferme ce navigateur et réessaie.";
      }
    };
    row.append(ic, tx, go);
    return row;
  }));
}

show(step);
