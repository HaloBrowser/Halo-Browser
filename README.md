<div align="center">

# Halo

🌍 Français · **[English](README.en.md)**

**Le navigateur rapide, beau et qui te protège : sans pubs, sans traqueurs, à tes couleurs.**

[![Télécharger Halo pour Windows](https://img.shields.io/badge/T%C3%A9l%C3%A9charger-Halo%20pour%20Windows-7c5cff?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/HaloBrowser/Halo-Browser/releases/latest/download/Halo-setup.exe)

[![Dernière version](https://img.shields.io/github/v/release/HaloBrowser/Halo-Browser?label=version&color=00e5ff)](https://github.com/HaloBrowser/Halo-Browser/releases/latest)
![Windows 10 et 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0a84ff)
![Gratuit et open source](https://img.shields.io/badge/gratuit-open%20source%20(GPLv3)-34c759)

![La page d'accueil de Halo](docs/accueil.jpg)

</div>

## Ce que Halo fait pour toi

- 🛡️ **Zéro pub, même sur YouTube.** Le bouclier bloque les pubs et les traqueurs sur tous les sites, vidéos YouTube comprises. Tu peux le régler site par site.
- 🎨 **7 thèmes qui changent tout.** La page d'accueil, la barre du haut et les réglages prennent les couleurs choisies, en un clic, sans redémarrer.
- 📊 **Tu vois ce que tu gagnes.** La page d'accueil compte les traqueurs bloqués, la bande passante économisée et le temps gagné.
- 🕵️ **Ta vie privée par défaut.** Halo brouille ton empreinte numérique, retire les traqueurs des liens (`utm`, `fbclid`…), demande aux sites de ne pas te pister (GPC) et coupe la pub ciblée intégrée au navigateur. Tout est déjà réglé à l'installation.
- ⚡ **Des raccourcis de recherche.** Tape `!yt chat` pour chercher sur YouTube, `!w Suisse` pour Wikipédia, `!gh` pour GitHub, `!tr` pour traduire… La barre de recherche de l'accueil fait aussi calculatrice.
- 🔄 **Toujours à jour.** Halo se met à jour tout seul. Tu peux aussi le faire en un clic dans les réglages, sans repasser par cette page.
- 🧩 **Toutes tes extensions.** Halo est basé sur Chromium, comme Brave : les extensions du Chrome Web Store fonctionnent.
- 🌍 **En français et en anglais.** Halo suit la langue de Windows.

<div align="center">

![Les thèmes de Halo : Cyber rouge, Océan, Forêt, Sunset rose, Néon violet et Clair](docs/themes.jpg)

*Cyber rouge, Océan, Forêt, Sunset rose, Néon violet, Clair (et Noir minimal)*

<img src="docs/bouclier.png" width="300" alt="Le bouclier de Halo sur un site d'actualité"> &nbsp;&nbsp;&nbsp; <img src="docs/reglages.png" width="300" alt="Le panneau Réglages Halo">

*Le bouclier, et le panneau Réglages Halo*

</div>

## Installer Halo

1. **[Télécharge `Halo-setup.exe`](https://github.com/HaloBrowser/Halo-Browser/releases/latest/download/Halo-setup.exe)** (environ 225 Mo, Windows 10 ou 11 en 64 bits).
2. Lance le fichier, puis clique sur **Installer Halo**. Pas besoin d'être administrateur.
3. C'est fini : Halo s'ouvre, et il se mettra à jour tout seul.

### « Windows a protégé votre ordinateur » ?

C'est normal, et Halo n'est pas dangereux. Windows affiche ce message pour tous les programmes qui
ne sont pas **signés** avec un certificat payant (plusieurs centaines de francs par an). Halo est un
projet gratuit, donc il n'en a pas.

Pour installer quand même :

1. Clique sur **Informations complémentaires**.
2. Clique sur **Exécuter quand même**.

Si ton navigateur bloque le téléchargement (« n'est pas fréquemment téléchargé »), ouvre la liste
des téléchargements et choisis **Conserver**.

Tu veux vérifier par toi-même ? Le code de Halo est entièrement public dans ce dépôt. La page de
chaque version donne aussi l'empreinte SHA-256 de `Halo-setup.exe`, et Halo la vérifie à chaque mise
à jour automatique.

### Désinstaller

Paramètres Windows → **Applications** → **Halo** → **Désinstaller**.

## Questions fréquentes

**Est-ce que je peux me connecter à Gmail, YouTube, Discord… ?**
Oui, tous les sites marchent normalement. Seule la *synchronisation* d'un compte Google dans le
navigateur n'est pas disponible, car Google la réserve à Chrome. Tes favoris et mots de passe restent
dans Halo.

**Halo envoie-t-il mes données quelque part ?**
Non. Halo n'a pas de compte et ne collecte rien. La seule demande qu'il fait de lui-même, c'est
regarder ici le numéro de la dernière version, pour les mises à jour. Elle ne contient aucune donnée
personnelle, et tu peux la couper dans les réglages.

**Et sur Mac, Linux ou téléphone ?**
Pour l'instant, Halo existe uniquement sur Windows.

---

## Pour les développeurs : compiler Halo soi-même

Halo est **Chromium recompilé**, avec des patchs C++ et des modules intégrés :

- `halo://` à la place de `chrome://`, et une interface 100 % Halo ;
- la barre du haut aux couleurs du thème choisi (palette dans le code du navigateur) ;
- les traqueurs intégrés de Chrome coupés (publicité ciblée Google, `sourceid=chrome`…) ;
- la page d'accueil, le panneau Réglages et le bouclier (uBlock Origin Lite + interface Halo) ;
- la mise à jour automatique depuis les Releases GitHub, avec vérification SHA-256.

Il faut : Windows 10/11 x64, **Visual Studio 2022** (C++ et SDK Windows), environ 150 Go libres sur un
disque rapide, 16 Go de RAM minimum, et plusieurs heures pour la première compilation.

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
| 8 | `scripts\08-tester.ps1` | normal | ~5 min, tests automatiques |
| ▶ | `lancer-halo.cmd` | double-clic | |

Si PowerShell refuse les scripts : `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
Chaque script peut être relancé s'il est interrompu ; `02b-patchs.ps1` repart toujours des fichiers d'origine.

### Organisation

| Dossier | Contenu |
|---|---|
| `scripts/` | téléchargement, branding, **patchs C++ de Chromium** (`02b-patchs.ps1`, `halo-ui-patches.mjs`), compilation, installateur, tests |
| `extensions/halo-core/` | accueil, panneau Réglages, raccourcis (`!yt`, `!w`…), calculatrice, nettoyage des liens, GPC, mises à jour |
| `boucliers/` | fenêtre du bouclier et statistiques, ajoutées au moteur uBlock Origin Lite |
| `vendor/ubol/` | uBlock Origin Lite (non modifié) |
| `installateur/` | `Halo-setup.exe` (WPF : écrans bienvenue / progression / fin) et `HaloMaj.cs` (mise à jour automatique) |
| `branding/` | icônes Halo |
| `config/` | options de compilation (`args.gn`), réglages par défaut (`initial_preferences`), identifiants des modules (`keys/ids.json`) |
| `docs/` | captures de cette page |

Les clés privées des modules (`config/keys/*.pem`) ne sont pas publiées. Elles ne servent pas à
compiler : `ids.json` contient les clés publiques qui fixent les identifiants des modules.

## Licence

GPLv3 (voir `LICENSE`). Composants tiers, dont Chromium et uBlock Origin Lite : voir `NOTICE.md`.
