# HALO: textes anglais de Halo ("Chrome" -> "Halo"...), comme les traductions françaises
# corrigées par halo-ui-patches.mjs (section 3).
# Les textes anglais des .grd servent à calculer le numéro de chaque traduction : les changer
# là casserait toutes les traductions. On corrige donc les .pak anglais au moment où ils sont
# fabriqués : halo-ui-patches.mjs insère ce code dans tools/grit/pak_util.py (commande repack).
import re as _halo_re

_HALO_EN_PAK = _halo_re.compile(r'^en-(US|GB)(_[A-Z]+)?\.pak$')
_HALO_KEEP = _halo_re.compile(
    r'(?<![\w-])Chrome(?![\w-])'
    r'(?! Web Store| OS| for Testing| Enterprise| Remote Desktop)')
_HALO_CHROMIUM = _halo_re.compile(r'(?<![\w-])Chromium(?![\w-])(?! Authors)')
_HALO_ABOUT = _halo_re.compile(
    r'\w+ is made possible by the (<a [^>]*>)Chromium(</a>) open source '
    r'project and other ')
_HALO_EXACT = {
    'Google services': 'Online services',
    'Other Google services': 'Other services',
    'Linked Google services': 'Linked services',
    'Sync and Google services': 'Sync and online services',
    'Google services settings': 'Profile settings',
    'You and Google': 'You and Halo',
}


def _HaloEnglishText(s):
  if s in _HALO_EXACT:
    return _HALO_EXACT[s]
  # À propos : le lien vers les licences (obligatoire) reste
  s = _HALO_ABOUT.sub(r'Halo is made possible by \1open source\2 projects and other ', s)
  if '[*.]google.com' in s:
    s = s.replace('google.com', 'example.com')
  s = _HALO_KEEP.sub('Halo', s)
  s = _HALO_CHROMIUM.sub('Halo', s)
  s = s.replace('Google Halo', 'Halo')
  s = s.replace('Google Password Manager', 'Halo Password Manager')
  s = s.replace('Halo is made possible by the Halo open source project and other ',
                'Halo is made possible by ')
  return s


def _HaloEnglish(pak_path, output_name):
  if not _HALO_EN_PAK.match(os.path.basename(output_name)):
    return
  pack = data_pack.ReadDataPack(pak_path)
  if pack.encoding != data_pack.UTF8:
    return
  out = {}
  for k, v in pack.resources.items():
    try:
      out[k] = _HaloEnglishText(v.decode('utf-8')).encode('utf-8')
    except UnicodeDecodeError:
      out[k] = v
  data_pack.WriteDataPack(out, pak_path, pack.encoding)
