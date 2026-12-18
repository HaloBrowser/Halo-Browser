# Halo V4 - remplace "Chromium" par le nom du produit dans TOUTE l'interface, toutes langues.
#
# Chromium écrit le nom du produit en dur dans des centaines de phrases (chrome/app/chromium_strings.grd)
# et dans leurs traductions (chrome/app/resources/chromium_strings_*.xtb). Chaque traduction est
# rattachée à sa phrase anglaise par une empreinte (id) calculée à partir du texte : si on change le
# texte anglais, l'id change. Ce script recalcule donc les ids avec grit (l'outil de Chromium) et
# met à jour les fichiers de traduction en conséquence.
#
# Repart TOUJOURS de la version d'origine (git HEAD) : relançable sans risque.
#
# Usage : python3 rebrand_strings.py <chemin src chromium> <Nom>

import io
import os
import re
import subprocess
import sys

src, name = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.join(src, "tools", "grit"))
from grit import grd_reader                      # noqa: E402
from grit.node import message as message_node    # noqa: E402

GRD = "chrome/app/chromium_strings.grd"
RES_DIR = os.path.join(src, "chrome", "app")

# "Chromium" seul (pas ChromiumOS, ChromiumUpdater...), sauf la mention légale "The Chromium Authors"
WORD = re.compile(r"(?<![\w-])Chromium(?![\w-])(?! Authors)")


def git_orig(path):
    return subprocess.run(["git", "-C", src, "show", "HEAD:" + path], capture_output=True,
                          check=True).stdout.decode("utf-8")


def rebrand(text):
    return WORD.sub(name, text)


def message_ids(grd_text):
    root = grd_reader.Parse(io.StringIO(grd_text), dir=RES_DIR, skip_validation_checks=True)
    out = []
    for node in root.Preorder():
        if isinstance(node, message_node.MessageNode):
            out.append((node.attrs["name"], node.GetCliques()[0].GetMessage().GetId()))
    return out


orig_grd = git_orig(GRD)
new_grd = rebrand(orig_grd)

old_ids, new_ids = message_ids(orig_grd), message_ids(new_grd)
if [n for n, _ in old_ids] != [n for n, _ in new_ids]:
    sys.exit("Structure du .grd différente après remplacement : arrêt")
id_map = {o: n for (_, o), (_, n) in zip(old_ids, new_ids) if o != n}

with open(os.path.join(src, GRD), "w", encoding="utf-8", newline="") as f:
    f.write(new_grd)
print(f"{GRD} : {len(orig_grd) and orig_grd.count('Chromium') - new_grd.count('Chromium')} remplacements, "
      f"{len(id_map)} phrases dont l'empreinte change")

TRANS = re.compile(r'(<translation id=")(\d+)(">)(.*?)(</translation>)', re.S)
total = 0
for fn in sorted(os.listdir(os.path.join(RES_DIR, "resources"))):
    if not (fn.startswith("chromium_strings_") and fn.endswith(".xtb")):
        continue
    rel = "chrome/app/resources/" + fn
    text = git_orig(rel)

    def fix(m):
        return m.group(1) + id_map.get(m.group(2), m.group(2)) + m.group(3) + rebrand(m.group(4)) + m.group(5)

    new = TRANS.sub(fix, text)
    total += text.count("Chromium") - new.count("Chromium")
    with open(os.path.join(src, rel), "w", encoding="utf-8", newline="") as f:
        f.write(new)
print(f"traductions : {total} remplacements")
