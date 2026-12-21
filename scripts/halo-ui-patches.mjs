// Halo V4 - retouches de l'interface Chromium (pages internes, textes français)
// Appelé par 02b-patchs.ps1 après restauration des fichiers d'origine (git).
// Usage : node halo-ui-patches.mjs <dossier src de Chromium>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
const P = f => path.join(SRC, f);
const read = f => fs.readFileSync(P(f), "utf8");
const write = (f, t) => { fs.writeFileSync(P(f), t); console.log("  patché : " + f); };

// ---------- 1. icône "chrome-product" des pages internes (Paramètres > À propos, etc.) = anneau Halo ----------
const n = x => +x.toFixed(2);
function ringPath(x0, y0, s) {
  const cx = x0 + s / 2, cy = y0 + s / 2;
  return [0.44, 0.29, 0.15].map(k => {
    const r = n(s * k);
    return `M${n(cx - r)} ${n(cy)}a${r} ${r} 0 1 0 ${n(2 * r)} 0a${r} ${r} 0 1 0 ${n(-2 * r)} 0Z`;
  }).join("");
}
for (const f of ["ui/webui/resources/cr_elements/icons.html.ts", "chrome/browser/resources/settings/icons.html.ts"]) {
  let t = read(f), count = 0;
  t = t.replace(/<g id="chrome-product"( viewBox="([^"]+)")?>[\s\S]*?<\/g>/g, (m, vbAttr, vb, off, whole) => {
    let x0 = 0, y0 = 0, s;
    if (vb) { const v = vb.split(/\s+/).map(Number); [x0, y0, s] = v; }
    else {
      const sets = [...whole.slice(0, off).matchAll(/<cr-iconset[^>]*size="(\d+)"/g)];
      s = sets.length ? +sets[sets.length - 1][1] : 24;
    }
    count++;
    return `<g id="chrome-product"${vbAttr || ""}><path fill-rule="evenodd" d="${ringPath(x0, y0, s)}"></path></g>`;
  });
  if (!count) throw new Error("chrome-product introuvable dans " + f);
  write(f, t);
}

// ---------- 2. logo en haut à gauche des pages internes (thème sombre) = logo Halo ----------
write("ui/webui/resources/images/chrome_logo_dark.svg",
  `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">` +
  `<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#00e5ff"/></linearGradient></defs>` +
  `<path fill="url(#h)" fill-rule="evenodd" d="${ringPath(0, 0, 24)}"/></svg>`);

// ---------- 3. textes français : "Chrome" -> "Halo" (sauf noms réels : Chrome Web Store, ChromeOS…) ----------
const KEEP = /(?<![\w-])Chrome(?![\w-])(?! Web Store| OS| for Testing| Enterprise| Remote Desktop)/g;
// + "Chromium" -> "Halo" (sauf la mention légale "The Chromium Authors"), "Google Halo" -> "Halo",
//   gestionnaire de mots de passe "de Google" -> "Halo" (il est local : pas de compte Google dans Halo)
const CHROMIUM = /(?<![\w-])Chromium(?![\w-])(?! Authors)/g;
const FILES = ["chrome/app/resources/generated_resources_fr.xtb", "components/strings/components_strings_fr.xtb",
  "chrome/app/resources/generated_resources_fr-CA.xtb", "components/strings/components_strings_fr-CA.xtb",
  "chrome/app/resources/chromium_strings_fr.xtb", "chrome/app/resources/chromium_strings_fr-CA.xtb",
  "components/strings/components_chromium_strings_fr.xtb", "components/strings/components_chromium_strings_fr-CA.xtb"];
for (const f of FILES) {
  let t = read(f), c = 0;
  // À propos : « fonctionne grâce au projet Open Source <lien>Chromium</lien> » -> « grâce à des projets <lien>Open Source</lien> »
  // (le lien et la page des licences, obligatoires, restent)
  t = t.replace(/(<translation id="\d+">)[^<]*fonctionne grâce au projet Open Source (<ph name="BEGIN_LINK_CHROMIUM" \/>)Chromium(<ph name="END_LINK_CHROMIUM" \/>)/g,
    (m, a, l1, l2) => (c++, a + "Halo fonctionne grâce à des projets " + l1 + "Open Source" + l2));
  // exemples et titres : sans Google
  t = t.replace(/(<translation id="\d+">)([^<]*\[\*\.\]google\.com[\s\S]*?)(<\/translation>)/g, (m, a, body, b) => (c++, a + body.replace(/google\.com/g, "exemple.com") + b));
  t = t.replace(/>Services Google</g, () => (c++, ">Services en ligne<"))
    .replace(/>Autres services Google</g, () => (c++, ">Autres services<"))
    .replace(/>Services Google associés</g, () => (c++, ">Services associés<"))
    .replace(/>Paramètres des services Google</g, () => (c++, ">Paramètres du profil<"));
  t = t.replace(/(<translation id="\d+">)([\s\S]*?)(<\/translation>)/g, (m, a, body, b) =>
    a + body.replace(KEEP, () => (c++, "Halo")).replace(CHROMIUM, () => (c++, "Halo"))
      .replace(/Google Halo/g, () => (c++, "Halo"))
      .replace(/[Gg]estionnaire de mots de passe (de )?Google/g, w => (c++, w[0] + "estionnaire de mots de passe Halo"))
      .replace(/Halo fonctionne grâce au projet Open Source Halo et à d'autres logiciels /g, () => (c++, "Halo fonctionne grâce à des logiciels ")) + b);
  // "Google et vous" (Paramètres) -> "Vous et Halo"
  t = t.replace(/>Google et vous</g, () => (c++, ">Vous et Halo<"));
  write(f, t);
  console.log(`    ${c} textes remplacés`);
}

// ---------- 4. textes anglais : mêmes corrections, dans les .pak anglais au moment où ils sont fabriqués ----------
// (les textes anglais des .grd ne peuvent pas changer : ils servent à numéroter les traductions)
{
  const f = "tools/grit/pak_util.py";
  let t = read(f);
  const code = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "halo-pak-anglais.py"), "utf8").replace(/\r\n/g, "\n");
  const a1 = "def _RepackMain(args):", a2 = "  if args.compress:\n    with open(args.output_pak_file, 'wb') as out:";
  for (const a of [a1, a2]) if (t.split(a).length !== 2) throw new Error("pak_util.py : point d'insertion introuvable : " + a);
  // (fonctions de remplacement : le code Python contient « $' », que replace() interpréterait)
  t = t.replace(a1, () => code + "\n\n" + a1).replace(a2, () => "  _HaloEnglish(out_path, args.output_pak_file)  # HALO\n" + a2);
  write(f, t);
}
