# Halo — un navigateur basé sur Chromium (comme Brave)

Halo est **Chromium recompilé** avec :

- une **page d'accueil Halo** (horloge, recherche, sites favoris, thèmes, statistiques de blocage) ;
- un **bouclier** en haut à droite : bloque pubs, traqueurs et pubs YouTube, avec autorisation site par site ;
- un **panneau Réglages Halo** (panneau latéral) ;
- une **barre du haut au style Halo** (violet / cyan) ;
- les **traqueurs intégrés de Chrome coupés** (publicité ciblée Google, cookies tiers, `sourceid=chrome`…) ;
- `halo://` à la place de `chrome://`, plus de « Chrome » ni « Demandez à Google » dans l'interface.

Windows 10/11 x64 uniquement.

## Installer

Télécharge `Halo-setup.exe` dans les **Releases** du dépôt et lance-le.
Halo s'installe dans `%LOCALAPPDATA%\Halo\Application` (désinstallation : Paramètres Windows → Applications).

## Compiler soi-même

Il faut : Windows 10/11 x64, **Visual Studio 2022** (C++ et SDK Windows), ~150 Go libres sur un disque rapide,
16 Go de RAM minimum, et plusieurs heures pour la 1re compilation.

1. Choisis le disque de travail : `$Drive` dans `scripts\env.ps1` (par défaut `G:`), et la ligne `HALO_EXE` de `lancer-halo.cmd`.
2. Lance les scripts dans l'ordre :

| # | Script | Terminal | Durée |
|---|---|---|---|
| 0 | `scripts\00-prerequis.ps1` | **administrateur** | 10-30 min |
| 1 | `scripts\01-telecharger.ps1` | normal (nouveau) | 1-3 h, ~100 Go |
| 2 | `scripts\02-branding.ps1` | normal | 1 min |
| 2b | `scripts\02b-patchs.ps1` | normal | quelques s |
| 3 | `scripts\03-compiler.ps1` (lance aussi l'étape 4) | normal | 2-6 h la 1re fois, puis 5-30 min |
| 4 | `scripts\04-extensions.ps1` | normal | quelques s (après une modif de `extensions\` ou `boucliers\`) |
| 5 | `scripts\05-installateur.ps1` (lance aussi l'étape 6) | normal | ~15 min → installateur Chromium |
| 6 | `scripts\06-interface-setup.ps1` | normal | quelques s → `Halo-setup.exe` avec l'interface Halo |
| ▶ | `lancer-halo.cmd` | double-clic | |

Si PowerShell refuse les scripts : `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
Chaque script peut être relancé s'il est interrompu ; `02b-patchs.ps1` repart toujours des fichiers d'origine.

## Organisation

| Dossier | Contenu |
|---|---|
| `scripts/` | téléchargement, branding, **patchs C++ de Chromium** (`02b-patchs.ps1`, `halo-ui-patches.mjs`), compilation, installateur |
| `extensions/halo-core/` | accueil, panneau Réglages, raccourcis (`!yt`, `!w`…), calculatrice, nettoyage des liens, GPC |
| `boucliers/` | fenêtre du bouclier et statistiques, ajoutées au moteur uBlock Origin Lite |
| `vendor/ubol/` | uBlock Origin Lite (non modifié) |
| `installateur/` | interface de `Halo-setup.exe` (WPF, écrans bienvenue / progression / fin) |
| `branding/` | icônes Halo |
| `config/` | options de compilation (`args.gn`), réglages par défaut (`initial_preferences`), identifiants des modules (`keys/ids.json`) |

## Notes

- Les clés privées des modules (`config/keys/*.pem`) ne sont pas publiées. Elles ne servent pas à compiler :
  `ids.json` contient les clés publiques qui fixent les identifiants des modules.
- La synchronisation d'un compte Google *dans le navigateur* n'est pas disponible (Google réserve ces clés d'API à Chrome).
  La connexion aux sites Google (Gmail, YouTube…) fonctionne normalement.

## Licence

GPLv3 (voir `LICENSE`). Composants tiers : voir `NOTICE.md`.
