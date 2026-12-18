# Mentions et licences

Halo est un navigateur construit sur des projets open source. Ce dépôt contient la « recette »
(patchs, scripts, modules) ; le code de Chromium est téléchargé par `scripts/01-telecharger.ps1`.

| Composant | Auteur | Licence | Où |
|---|---|---|---|
| Chromium 159 | The Chromium Authors | BSD 3 clauses (+ licences des bibliothèques tierces, voir `halo://credits`) | téléchargé, modifié par `scripts/02-branding.ps1`, `02b-patchs.ps1` |
| uBlock Origin Lite | Raymond Hill | GPLv3 | `vendor/ubol` (non modifié), transformé en « Boucliers Halo » par `scripts/make-boucliers.mjs` |
| Halo (scripts, patchs, accueil, bouclier, icônes) | les auteurs de Halo | GPLv3 (voir `LICENSE`) | tout le reste |

Le moteur de blocage est sous GPLv3 : quiconque distribue Halo (le setup.exe) doit aussi fournir
ce code source, licence comprise. Publier ce dépôt avec l'installateur suffit.

Halo est compilé avec les codecs H.264/AAC (`proprietary_codecs`, `ffmpeg_branding = "Chrome"`),
couverts par des brevets dans certains pays.

Halo n'est ni affilié à Google ni approuvé par Google. Chrome et Chromium sont des marques de Google LLC.
