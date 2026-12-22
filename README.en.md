<div align="center">

# Halo

🌍 English · **[Français](README.md)**

**The fast, good-looking browser that protects you: no ads, no trackers, in your colors.**

[![Download Halo for Windows](https://img.shields.io/badge/Download-Halo%20for%20Windows-7c5cff?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/HaloBrowser/Halo-Browser/releases/latest/download/Halo-setup.exe)

[![Latest version](https://img.shields.io/github/v/release/HaloBrowser/Halo-Browser?label=version&color=00e5ff)](https://github.com/HaloBrowser/Halo-Browser/releases/latest)
![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0a84ff)
![Free and open source](https://img.shields.io/badge/free-open%20source%20(GPLv3)-34c759)

![Halo's home page](docs/en/home.jpg)

</div>

## What Halo does for you

- 🛡️ **Zero ads, even on YouTube.** The shield blocks ads and trackers on every site, YouTube videos included. You can adjust it site by site.
- 🎨 **7 themes that change everything.** The home page, the top bar and the settings take on the colors you pick, in one click, no restart. Or choose your own 2 colors.
- 🖼️ **Your home page.** Your photo or the picture of the day as wallpaper, the weather, quick notes and your favorite sites.
- 📊 **See what you save.** The home page counts the trackers blocked, the bandwidth saved and the time saved, with a chart of your week.
- 🕵️ **Private by default.** Halo scrambles your fingerprint, strips trackers from links (`utm`, `fbclid`…), asks sites not to track you (GPC) and turns off the browser's built-in ad targeting. It's all set up when you install it.
- ⚡ **Search shortcuts.** Type `!yt cats` to search YouTube, `!w Switzerland` for Wikipedia, `!gh` for GitHub, `!tr` to translate… The home page search bar is also a calculator.
- 📥 **Switch in 1 minute.** On first launch, Halo brings over your bookmarks and history from Chrome, Edge, Opera or Brave.
- 🔄 **Always up to date.** Halo updates itself. You can also update in one click from the settings.
- 🧩 **All your extensions.** Halo is built on Chromium, like Brave: Chrome Web Store extensions work.
- 🌍 **English and French.** Halo follows your Windows language.

<div align="center">

![Halo's themes: Cyber red, Ocean, Forest, Pink sunset, Neon purple and Light](docs/en/themes.jpg)

*Cyber red, Ocean, Forest, Pink sunset, Neon purple, Light (and Pure black)*

<img src="docs/en/shield.png" width="300" alt="Halo's shield on a news site"> &nbsp;&nbsp;&nbsp; <img src="docs/en/settings.png" width="300" alt="The Halo Settings panel">

*The shield, and the Halo Settings panel*

</div>

## Install Halo

1. **[Download `Halo-setup.exe`](https://github.com/HaloBrowser/Halo-Browser/releases/latest/download/Halo-setup.exe)** (about 190 MB, Windows 10 or 11, 64-bit).
2. Run it, then click **Install Halo**. No admin rights needed.
3. Done: Halo opens, and it keeps itself up to date.

### “Windows protected your PC”?

That's normal, and Halo isn't dangerous. Windows shows this message for every program that isn't
**signed** with a paid certificate (several hundred dollars a year). Halo is a free project, so it
doesn't have one.

To install anyway:

1. Click **More info**.
2. Click **Run anyway**.

If your browser blocks the download (“not commonly downloaded”), open your downloads list and
choose **Keep**.

Want to check for yourself? Halo's code is fully public in this repository. Each release page also
lists the SHA-256 fingerprint of `Halo-setup.exe`, and Halo checks it on every automatic update.

### Uninstall

Windows Settings → **Apps** → **Halo** → **Uninstall**.

## FAQ

**Can I sign in to Gmail, YouTube, Discord…?**
Yes, every site works normally. Only *syncing* a Google account inside the browser isn't
available, because Google keeps it for Chrome. Your bookmarks and passwords stay in Halo.

**Does Halo send my data anywhere?**
No. Halo has no account and collects nothing. The only request it makes on its own is checking here
for the latest version number, for updates. It contains no personal data, and you can turn it off in
the settings.

**What about Mac, Linux or phones?**
For now, Halo is Windows only.

---

## For developers: build Halo yourself

Halo is **Chromium, rebuilt** with C++ patches and built-in modules: `halo://` instead of `chrome://`,
a top bar in the theme's colors, Chrome's built-in trackers turned off, the home page, Settings panel
and shield (uBlock Origin Lite + Halo interface), and automatic updates from GitHub Releases with a
SHA-256 check.

You need Windows 10/11 x64, **Visual Studio 2022** (C++ and Windows SDK), about 150 GB free on a fast
drive, 16 GB of RAM or more, and several hours for the first build. Then run the scripts in
`scripts\` in order (`00-prerequis.ps1` as administrator, then `01` to `06`, and `08-tester.ps1` for
the automated tests). The full table, in French, is in the [French README](README.md#pour-les-développeurs--compiler-halo-soi-même).

The private keys of the modules (`config/keys/*.pem`) are not published. They aren't needed to build:
`ids.json` holds the public keys that fix the module IDs.

## License

GPLv3 (see `LICENSE`). Third-party components, including Chromium and uBlock Origin Lite: see `NOTICE.md`.
