# Halo V4 - étape 2b : modifications du code C++ de Chromium
# Repart toujours des fichiers d'origine (git) puis applique tous les patchs : relançable sans risque.

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
Set-Location $Src
[Environment]::CurrentDirectory = $Src
$utf8 = New-Object System.Text.UTF8Encoding($false)

$files = @(
  "chrome\app\chrome_main_delegate.cc",
  "chrome\browser\extensions\component_loader.cc",
  "chrome\browser\ui\startup\first_run_service.cc",
  "components\vector_icons\chromium\product.icon",
  "components\vector_icons\chromium\product_refresh.icon",
  "chrome\app\vector_icons\chrome_product.icon",
  "components\search\ntp_features.cc",
  "components\omnibox\browser\omnibox_prefs.cc",
  "chrome\browser\ui\extensions\extensions_menu_view_model.cc",
  "chrome\browser\themes\theme_service.cc",
  "extensions\browser\ui_util.cc",
  "extensions\browser\extension_util.cc",
  "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc",
  "components\url_formatter\url_formatter.cc",
  "chrome\common\chrome_content_client.cc",
  "chrome\browser\chrome_content_browser_client.cc",
  "chrome\browser\autocomplete\chrome_autocomplete_scheme_classifier.cc",
  "ui\webui\resources\cr_elements\icons.html.ts",
  "chrome\browser\resources\settings\icons.html.ts",
  "ui\webui\resources\images\chrome_logo_dark.svg",
  "chrome\app\resources\generated_resources_fr.xtb",
  "components\strings\components_strings_fr.xtb",
  "components\search_engines\template_url.cc",
  "chrome\browser\ui\color\chrome_color_mixers.cc",
  "chrome\browser\ui\startup\infobar_utils.cc",
  "chrome\browser\ui\toolbar\toolbar_actions_model.cc",
  "components\content_settings\core\browser\cookie_settings.cc",
  "chrome\browser\preloading\preloading_prefs.cc",
  "chrome\browser\net\profile_network_context_service.cc",
  "chrome\browser\ui\browser_ui_prefs.cc",
  "chrome\VERSION",
  "chrome\browser\ui\views\extensions\extensions_menu_delegate_desktop.cc",
  "net\base\features.cc",
  "net\dns\public\doh_provider_entry.cc",
  "chrome\browser\net\stub_resolver_config_reader.cc",
  "chrome\browser\permissions\quiet_notification_permission_ui_state.cc",
  "components\privacy_sandbox\privacy_sandbox_prefs.cc",
  "components\signin\internal\identity_manager\primary_account_manager.cc",
  "chrome\browser\ui\webui\settings\settings_ui.cc",
  "components\search_engines\template_url_starter_pack_data.cc",
  "chrome\app\resources\generated_resources_fr-CA.xtb",
  "components\strings\components_strings_fr-CA.xtb",
  "chrome\browser\ui\webui\settings\search_engines_handler.cc",
  "chrome\browser\resources\settings\privacy_page\security\security_page.html.ts",
  "chrome\browser\resources\settings\clear_browsing_data_dialog\clear_browsing_data_dialog.html.ts",
  "chrome\browser\resources\settings\autofill_page\autofill_page.html.ts",
  "chrome\browser\resources\settings\autofill_page\autofill_page_v2.html.ts",
  "chrome\browser\resources\settings\appearance_page\appearance_page.ts",
  "chrome\browser\resources\history\app.ts",
  "chrome\browser\prefs\browser_prefs.cc",
  "extensions\browser\api\storage\storage_frontend.cc",
  "components\strings\components_chromium_strings_fr.xtb",
  "components\strings\components_chromium_strings_fr-CA.xtb",
  "tools\grit\pak_util.py"
)
$ErrorActionPreference = "Continue"
git checkout -- $files
$ErrorActionPreference = "Stop"

function Read-Src($f) { ([IO.File]::ReadAllText($f, $utf8)) -replace "`r`n", "`n" }
function Write-Src($f, $t) { [IO.File]::WriteAllText($f, $t, $utf8); Write-Host "  patché : $f" -ForegroundColor Green }
function Insert-Before($f, $anchor, $code) {
  $t = Read-Src $f
  $n = ([regex]::Matches($t, [regex]::Escape($anchor))).Count
  if ($n -ne 1) { throw "Point d'insertion trouvé $n fois dans $f (attendu : 1)" }
  Write-Src $f $t.Replace($anchor, ($code -replace "`r`n", "`n") + $anchor)
}

# --- Patch 1a : halo-core (accueil, réglages, raccourcis) = composant INTERNE du navigateur, comme chez Brave :
#     prêt avant la 1re fenêtre, donc le 1er onglet est toujours l'accueil Halo.
Insert-Before "chrome\browser\extensions\component_loader.cc" "#if BUILDFLAG(ENABLE_HANGOUT_SERVICES_EXTENSION)`n  const bool enable_hangout_services_extension_for_testing =" @'
#if BUILDFLAG(IS_WIN)
  // HALO: composant Halo (accueil, reglages, raccourcis), <chrome.exe>\halo_extensions\halo-core
  if (!should_disable_background_extensions) {
    base::FilePath halo_exe_dir;
    if (base::PathService::Get(base::DIR_MODULE, &halo_exe_dir)) {
      base::FilePath halo_core =
          halo_exe_dir.Append(FILE_PATH_LITERAL("halo_extensions"))
              .Append(FILE_PATH_LITERAL("halo-core"));
      // Manifeste lu une seule fois au demarrage (HaloPreloadCoreManifest) : ici la lecture
      // du disque est interdite quand on cree un nouveau profil (plantage sinon).
      const std::optional<base::DictValue>& halo_manifest = HaloCoreManifest();
      if (halo_manifest) {
        Remove(GenerateId(*halo_manifest));
        Add(halo_manifest->Clone(), halo_core, true);
      }
    }
  }
#endif

'@
Insert-Before "chrome\browser\extensions\component_loader.cc" "ExtensionId ComponentLoader::AddOrReplace(const base::FilePath& path) {" @'
// HALO: manifeste de halo-core, lu une seule fois au demarrage du navigateur
// (appele par chrome_main_delegate.cc, avant l'interdiction des lectures disque).
static std::optional<base::DictValue>& HaloCoreManifest() {
  static base::NoDestructor<std::optional<base::DictValue>> halo_manifest;
  return *halo_manifest;
}

void HaloPreloadCoreManifest();
void HaloPreloadCoreManifest() {
  base::FilePath halo_exe_dir;
  if (HaloCoreManifest() ||
      !base::PathService::Get(base::DIR_MODULE, &halo_exe_dir)) {
    return;
  }
  base::FilePath halo_core =
      halo_exe_dir.Append(FILE_PATH_LITERAL("halo_extensions"))
          .Append(FILE_PATH_LITERAL("halo-core"));
  if (!base::PathExists(halo_core)) {
    return;
  }
  std::string error;
  HaloCoreManifest() = file_util::LoadManifest(halo_core, &error);
  if (!HaloCoreManifest()) {
    LOG(ERROR) << "Halo: halo-core illisible: " << error;
  }
}

'@
$f = "chrome\browser\extensions\component_loader.cc"
$t = Read-Src $f
Write-Src $f $t.Replace('#include "base/logging.h"', "#include `"base/logging.h`"`n#include `"base/no_destructor.h`"")

# --- Patch 1b : les autres modules Halo (Boucliers Halo…) sont chargés au démarrage depuis
#     <chrome.exe>\halo_extensions. (Pas en composant : Chromium ne gère pas le filtrage réseau
#     des composants, cf. TODO crbug.com/40508457 dans extension_registrar.cc)
Insert-Before "chrome\app\chrome_main_delegate.cc" "#if !defined(BUILDING_CHROME_RENDERER)`n  const bool is_browser = !command_line.HasSwitch(switches::kProcessType);" @'
#if !defined(BUILDING_CHROME_RENDERER) && BUILDFLAG(IS_WIN)
  // HALO: modules Halo, charges depuis <dossier de chrome.exe>\halo_extensions
  if (!command_line.HasSwitch(switches::kProcessType)) {
    extensions::HaloPreloadCoreManifest();
    base::FilePath halo_exe_dir;
    if (base::PathService::Get(base::DIR_MODULE, &halo_exe_dir)) {
      base::FileEnumerator halo_dirs(
          halo_exe_dir.Append(FILE_PATH_LITERAL("halo_extensions")), false,
          base::FileEnumerator::DIRECTORIES);
      base::CommandLine* halo_cl = base::CommandLine::ForCurrentProcess();
      base::FilePath::StringType halo_list =
          halo_cl->GetSwitchValueNative("load-extension");
      bool halo_found = false;
      for (base::FilePath p = halo_dirs.Next(); !p.empty();
           p = halo_dirs.Next()) {
        if (p.BaseName().value() == FILE_PATH_LITERAL("halo-core")) {
          continue;  // composant interne (component_loader.cc)
        }
        if (!halo_list.empty()) {
          halo_list += FILE_PATH_LITERAL(",");
        }
        halo_list += p.value();
        halo_found = true;
      }
      if (halo_found) {
        halo_cl->AppendSwitchNative("load-extension", halo_list);
      }
    }
  }
#endif

'@
$f = "chrome\app\chrome_main_delegate.cc"
$t = Read-Src $f
Write-Src $f $t.Replace('#include "base/files/file_path.h"', "#include `"base/files/file_enumerator.h`"`n#include `"base/files/file_path.h`"")
Insert-Before "chrome\app\chrome_main_delegate.cc" "std::optional<int> ChromeMainDelegate::BasicStartupComplete() {" @'
#if BUILDFLAG(IS_WIN)
namespace extensions {
void HaloPreloadCoreManifest();  // HALO: component_loader.cc
}  // namespace extensions
#endif

'@

# --- Patch 2 : les modules Halo ne se présentent pas comme des extensions :
#     absents de la page chrome://extensions et du menu "pièce de puzzle" (boutons épinglés conservés)
Insert-Before "chrome\browser\ui\extensions\extensions_menu_view_model.cc" "  auto action_model = delegate_->CreateActionViewModel(action_id);`n  if (action_model) {`n    action_icon_subscriptions_" @'
  // HALO: pas de module Halo (bouclier, reglages) dans le menu des extensions
  if (const extensions::Extension* halo_ext =
          GetExtension(*browser_->GetProfile(), action_id);
      halo_ext && halo_ext->path().DirName().BaseName().value() ==
                      FILE_PATH_LITERAL("halo_extensions")) {
    return nullptr;
  }

'@
Insert-Before "extensions\browser\ui_util.cc" "  return ShouldDisplayInExtensionSettings(extension.GetType(),`n                                          extension.location());" @'
  // HALO: les modules Halo (dossier halo_extensions) font partie du navigateur
  if (extension.path().DirName().BaseName().value() ==
      FILE_PATH_LITERAL("halo_extensions")) {
    return false;
  }

'@

# --- Patch 2b : le Bouclier marche aussi en navigation privée (Chromium y coupe toutes les extensions,
#     sauf ses composants ; un module Halo fait partie du navigateur)
Insert-Before "extensions\browser\extension_util.cc" "    if (extension->is_login_screen_extension()) {`n      return true;`n    }`n#if BUILDFLAG(IS_CHROMEOS)" @'
    // HALO: les modules Halo (dossier halo_extensions) marchent en navigation privee
    if (extension->path().DirName().BaseName().value() ==
        FILE_PATH_LITERAL("halo_extensions")) {
      return true;
    }

'@

# --- Patch 3 : pas de page "Connectez-vous à Halo" au premier lancement (pas de synchro Google)
$f = "chrome\browser\ui\startup\first_run_service.cc"
$t = Read-Src $f
$old = "bool ShouldOpenFirstRun(Profile* profile) {`n  return IsFirstRunEligibleProcess()"
if (-not $t.Contains($old)) { throw "ShouldOpenFirstRun introuvable dans $f" }
# (constante "de configuration" : clang ne signale pas le code qui suit comme inaccessible)
Write-Src $f $t.Replace($old, "bool ShouldOpenFirstRun(Profile* profile) {`n  // HALO: pas d'ecran de connexion au 1er lancement`n  static const bool kHaloShowFirstRun = false;`n  if (!kHaloShowFirstRun) {`n    return false;`n  }`n  return IsFirstRunEligibleProcess()")

# --- Patch 4 : logo produit (onglets, barres d'info, menus) = anneau Halo au lieu du logo Chromium/Chrome
function Format-Num($x) {
  if ($x -eq [math]::Floor($x)) { return [string][int]$x }
  return [string]::Format([Globalization.CultureInfo]::InvariantCulture, "{0:0.##}f", $x)
}
function Halo-Icon($size) {
  $c = Format-Num ($size / 2)
  $r1 = Format-Num ($size * 0.44); $r2 = Format-Num ($size * 0.29); $r3 = Format-Num ($size * 0.15)
  # anneau + point central (règle de remplissage pair-impair par défaut)
  "CANVAS_DIMENSIONS, $size,`nCIRCLE, $c, $c, $r1,`nCIRCLE, $c, $c, $r2,`nCIRCLE, $c, $c, $r3`n"
}
foreach ($f in "components\vector_icons\chromium\product.icon", "components\vector_icons\chromium\product_refresh.icon", "chrome\app\vector_icons\chrome_product.icon") {
  $size = [int]([regex]::Match((Read-Src $f), 'CANVAS_DIMENSIONS,\s*(\d+)').Groups[1].Value)
  Write-Src $f (Halo-Icon $size)
}

# --- Patch 5 : pas de bandeau "Personnaliser" en bas de l'accueil Halo
function Replace-Once($f, $old, $new) {
  $t = Read-Src $f
  if (-not $t.Contains($old)) { throw "Texte introuvable dans $f : $old" }
  Write-Src $f $t.Replace($old, ($new -replace "`r`n", "`n"))
}
Replace-Once "components\search\ntp_features.cc" "BASE_FEATURE(kNtpFooter, base::FEATURE_ENABLED_BY_DEFAULT);" "BASE_FEATURE(kNtpFooter, base::FEATURE_DISABLED_BY_DEFAULT);  // HALO"

# --- Patch 6 : pas de bouton "Mode IA" (Google) dans la barre d'adresse par défaut
Replace-Once "components\omnibox\browser\omnibox_prefs.cc" "      kShowAiModeOmniboxButton, true," "      kShowAiModeOmniboxButton, false,  // HALO"

# --- Patch 7 : thème du navigateur sombre par défaut (thème par défaut de Chromium, en mode sombre)
Replace-Once "chrome\browser\themes\theme_service.cc" "      prefs::kBrowserColorScheme,`n      std::to_underlying(ThemeService::BrowserColorScheme::kSystem));" "      prefs::kBrowserColorScheme,`n      std::to_underlying(ThemeService::BrowserColorScheme::kDark));  // HALO"

# --- Patch 8 : barre d'adresse : "Rechercher sur <moteur> ou saisir une URL" au lieu de "Demandez à Google"
Replace-Once "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc" "  return template_url_service && is_aim_popup_enabled &&" "  static const bool kHaloAskPlaceholder = false;  // HALO`n  return kHaloAskPlaceholder && template_url_service && is_aim_popup_enabled &&"
Replace-Once "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc" "  out_a11y_placeholder = std::nullopt;`n  out_placeholder_text = std::u16string();" "  static const bool kHaloAimPlaceholder = false;  // HALO: pas d'invite IA Google`n  out_a11y_placeholder = std::nullopt;`n  out_placeholder_text = std::u16string();"
Replace-Once "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc" "  } else if (ShouldInstallAimPlaceholderText(controller)) {" "  } else if (kHaloAimPlaceholder &&`n             ShouldInstallAimPlaceholderText(controller)) {"

# --- Patch 9 : adresses halo:// pour les pages internes, comme brave:// chez Brave
#     a) "halo" est un schéma d'adresse reconnu
Replace-Once "chrome\common\chrome_content_client.cc" "    schemes->standard_schemes.push_back(standard_scheme);`n" "    schemes->standard_schemes.push_back(standard_scheme);`n  schemes->standard_schemes.push_back(`"halo`");  // HALO: halo://`n"
#     b) taper halo://settings ouvre chrome://settings
Insert-Before "chrome\browser\chrome_content_browser_client.cc" "void ChromeContentBrowserClient::BrowserURLHandlerCreated(" @'
// HALO: halo://... = chrome://... (adresses des pages internes, comme brave://)
static bool HandleHaloSchemeRewrite(GURL* url,
                                    content::BrowserContext* browser_context) {
  if (url->SchemeIs("halo")) {
    GURL::Replacements halo_replacements;
    halo_replacements.SetSchemeStr(content::kChromeUIScheme);
    *url = url->ReplaceComponents(halo_replacements);
  }
  return false;
}

'@
Replace-Once "chrome\browser\chrome_content_browser_client.cc" "  handler->AddHandlerPair(&HandleNewTabPageLocationOverride," "  handler->AddHandlerPair(&HandleHaloSchemeRewrite,  // HALO`n                          BrowserURLHandler::null_handler());`n  handler->AddHandlerPair(&HandleNewTabPageLocationOverride,"
#     c) la barre d'adresse traite halo://… comme une adresse (pas une recherche)
Replace-Once "chrome\browser\autocomplete\chrome_autocomplete_scheme_classifier.cc" "       base::EqualsCaseInsensitiveASCII(scheme, url::kDataScheme))) {" "       base::EqualsCaseInsensitiveASCII(scheme, url::kDataScheme) ||`n       base::EqualsCaseInsensitiveASCII(scheme, `"halo`"))) {  // HALO"
#     d) affichage : chrome://… s'affiche halo://… (barre d'adresse, historique, favoris…)
Replace-Once "components\url_formatter\url_formatter.cc" "  DCHECK(adjustments);`n  adjustments->clear();" @'
  DCHECK(adjustments);
  // HALO: les pages internes s'affichent en halo:// (comme brave://)
  if (url.SchemeIs("chrome")) {
    GURL::Replacements halo_replacements;
    halo_replacements.SetSchemeStr("halo");
    GURL halo_url = url.ReplaceComponents(halo_replacements);
    if (halo_url.is_valid() && halo_url.SchemeIs("halo")) {
      return FormatUrlWithAdjustments(halo_url, format_types, unescape_rules,
                                      new_parsed, prefix_end, adjustments);
    }
  }
  adjustments->clear();
'@

# --- Patch 11 : invite neutre dans la barre d'adresse (comme l'accueil Halo), sans nom de moteur
$haloOldPh = @'
    out_placeholder_text = l10n_util::GetStringFUTF16(
        ShouldUseAskPlaceholderText(client->IsAimPopupEnabled(),
                                    client->GetTemplateURLService())
            ? IDS_WEBUI_OMNIBOX_PLACEHOLDER_TEXT
            : IDS_OMNIBOX_PLACEHOLDER_TEXT,
        default_provider->short_name());
'@
$haloNewPh = @'
    // HALO: invite neutre, comme l'accueil Halo (en francais si Halo est en francais, sinon en anglais)
    (void)default_provider;
    out_placeholder_text =
        base::StartsWith(base::i18n::GetConfiguredLocale(), "fr")
            ? u"Rechercher sur le Web ou saisir une adresse"
            : u"Search the web or type a URL";
'@
Replace-Once "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc" ($haloOldPh -replace "`r`n", "`n") $haloNewPh
Replace-Once "chrome\browser\ui\views\omnibox\omnibox_placeholder_util.cc" '#include "base/strings/strcat.h"' "#include `"base/i18n/rtl.h`"`n#include `"base/strings/strcat.h`"`n#include `"base/strings/string_util.h`""

# --- Patch 12 : recherches sans traceurs Chrome : pas de "sourceid=chrome" ni de statistiques
#     de saisie (gs_lcrp) envoyées au moteur de recherche
Replace-Once "components\search_engines\template_url.cc" "            HandleReplacement(`"sourceid`", `"chrome`", replacement, &url);" "            // HALO: pas de sourceid=chrome"
Replace-Once "components\search_engines\template_url.cc" "        if (searchbox_stats_size == 0) {`n          break;`n        }" "        static const bool kHaloNoSearchboxStats = true;  // HALO`n        if (searchbox_stats_size == 0 || kHaloNoSearchboxStats) {`n          break;`n        }"

Replace-Once "components\search_engines\template_url.cc" "        if (!source_param.empty()) {" "        static const bool kHaloNoSource = true;  // HALO: pas de source=chrome.ob`n        if (!source_param.empty() && !kHaloNoSource) {"
Replace-Once "components\search_engines\template_url.cc" "          HandleReplacement(`"oq`", original_query, replacement, &url);" "          static const bool kHaloNoOq = true;  // HALO: pas de oq=`n          if (!kHaloNoOq) {`n            HandleReplacement(`"oq`", original_query, replacement, &url);`n          }"

# --- Patch 13 : barre du haut au style Halo : suit le thème choisi dans Réglages Halo / l'accueil
#     (Néon, Cyber rouge, Océan, Forêt, Sunset, Noir, Clair). Le module Halo écrit le thème dans son
#     stockage ; storage_frontend.cc prévient le navigateur (component_loader.cc), qui le garde dans
#     « halo.theme » (Local State) et redessine. Couleurs = THEMES de extensions\halo-core\shields.js.
Insert-Before "chrome\browser\ui\color\chrome_color_mixers.cc" "void AddChromeColorMixers(ui::ColorProvider* provider," @'
// HALO: couleurs de la barre du haut selon le theme Halo (halo-core/shields.js, THEMES)
struct HaloPalette {
  const char* id;
  SkColor page;  // fond
  SkColor a1;    // accent 1
  SkColor a2;    // accent 2 (icones)
  SkColor fg;    // texte
};
constexpr HaloPalette kHaloPalettes[] = {
    {"neon", SkColorSetRGB(0x0D, 0x0B, 0x1E), SkColorSetRGB(0x7C, 0x5C, 0xFF),
     SkColorSetRGB(0x00, 0xE5, 0xFF), SkColorSetRGB(0xEE, 0xEC, 0xFF)},
    {"rouge", SkColorSetRGB(0x14, 0x07, 0x0A), SkColorSetRGB(0xFF, 0x2D, 0x55),
     SkColorSetRGB(0xFF, 0x9F, 0x0A), SkColorSetRGB(0xF5, 0xEA, 0xEA)},
    {"ocean", SkColorSetRGB(0x06, 0x14, 0x1F), SkColorSetRGB(0x0A, 0x84, 0xFF),
     SkColorSetRGB(0x30, 0xD5, 0xC8), SkColorSetRGB(0xE6, 0xF2, 0xFF)},
    {"foret", SkColorSetRGB(0x07, 0x13, 0x0C), SkColorSetRGB(0x34, 0xC7, 0x59),
     SkColorSetRGB(0xA3, 0xE6, 0x35), SkColorSetRGB(0xE8, 0xF5, 0xEC)},
    {"sunset", SkColorSetRGB(0x1A, 0x0A, 0x1F), SkColorSetRGB(0xFF, 0x5F, 0xA2),
     SkColorSetRGB(0xFF, 0xB8, 0x6C), SkColorSetRGB(0xFB, 0xEA, 0xF3)},
    {"noir", SkColorSetRGB(0x0A, 0x0A, 0x0A), SkColorSetRGB(0x8A, 0x8A, 0x8A),
     SkColorSetRGB(0xDD, 0xDD, 0xDD), SkColorSetRGB(0xEE, 0xEE, 0xEE)},
    {"clair", SkColorSetRGB(0xFF, 0xFF, 0xFF), SkColorSetRGB(0x5B, 0x5B, 0xD6),
     SkColorSetRGB(0x0E, 0xA5, 0xE9), SkColorSetRGB(0x1B, 0x1B, 0x2F)},
};

static HaloPalette HaloCurrentPalette() {
  if (g_browser_process && g_browser_process->local_state()) {
    const std::string& id =
        g_browser_process->local_state()->GetString("halo.theme");
    for (const HaloPalette& p : kHaloPalettes) {
      if (id == p.id) {
        return p;
      }
    }
    // theme sur mesure « c:RRGGBB:RRGGBB » (2 couleurs choisies dans Reglages Halo), toujours sombre
    uint32_t c1 = 0, c2 = 0;
    if (id.size() == 15 && id.starts_with("c:") && id[8] == ':' &&
        base::HexStringToUInt(std::string_view(id).substr(2, 6), &c1) &&
        base::HexStringToUInt(std::string_view(id).substr(9, 6), &c2)) {
      const SkColor a1 = SkColorSetRGB((c1 >> 16) & 0xFF, (c1 >> 8) & 0xFF, c1 & 0xFF);
      const SkColor a2 = SkColorSetRGB((c2 >> 16) & 0xFF, (c2 >> 8) & 0xFF, c2 & 0xFF);
      return {"c",
              color_utils::AlphaBlend(a1, SkColorSetRGB(0x0B, 0x0B, 0x12), 0.07f),
              a1, a2,
              color_utils::AlphaBlend(a1, SkColorSetRGB(0xF2, 0xF2, 0xF7), 0.06f)};
    }
  }
  return kHaloPalettes[0];
}

static void AddHaloColorMixer(ui::ColorProvider* provider,
                              const ui::ColorProviderKey& key) {
  if (key.custom_theme) {
    return;
  }
  const HaloPalette p = HaloCurrentPalette();
  const bool halo_dark = color_utils::IsDark(p.page);
  // theme sombre en mode sombre, theme clair en mode clair (sinon : couleurs de Chromium)
  if (halo_dark !=
      (key.color_mode == ui::ColorProviderKey::ColorMode::kDark)) {
    return;
  }
  // t = part de la couleur b dans le melange de a et b
  auto mix = [](SkColor a, SkColor b, float t) {
    return color_utils::AlphaBlend(b, a, t);
  };
  const SkColor kFrame = p.page;
  const SkColor kFrameInactive = mix(p.page, p.a1, 0.04f);
  const SkColor kBar = mix(p.page, p.a1, 0.09f);
  const SkColor kWell = p.page;
  const SkColor kWellHover = mix(p.page, p.a1, 0.05f);
  const SkColor kViolet = p.a1;
  const SkColor kCyan = p.a2;
  const SkColor kCyanSoft = mix(p.a2, halo_dark ? SK_ColorWHITE : SK_ColorBLACK, 0.45f);
  const SkColor kText = p.fg;
  const SkColor kTextDim = mix(mix(p.fg, p.a1, 0.3f), p.page, 0.25f);
  const SkColor kLine = mix(p.page, p.a1, 0.22f);

  ui::ColorMixer& mixer = provider->AddMixer();
  mixer[ui::kColorFrameActive] = {kFrame};
  mixer[ui::kColorFrameInactive] = {kFrameInactive};
  mixer[kColorToolbar] = {kBar};
  mixer[kColorTabBackgroundActiveFrameActive] = {kBar};
  mixer[kColorTabBackgroundActiveFrameInactive] = {kBar};
  mixer[kColorTabBackgroundInactiveFrameActive] = {kFrame};
  mixer[kColorTabBackgroundInactiveFrameInactive] = {kFrameInactive};
  mixer[kColorTabForegroundActiveFrameActive] = {kText};
  mixer[kColorTabForegroundInactiveFrameActive] = {kTextDim};
  mixer[kColorTabDividerFrameActive] = {kLine};
  mixer[kColorNewTabButtonForegroundFrameActive] = {kCyan};
  mixer[kColorLocationBarBackground] = {kWell};
  mixer[kColorLocationBarBackgroundHovered] = {kWellHover};
  mixer[kColorLocationBarBorder] = {SkColorSetA(kViolet, 0x99)};
  mixer[kColorLocationBarBorderOpaque] = {kViolet};
  mixer[kColorOmniboxText] = {kText};
  mixer[kColorToolbarButtonIcon] = {kCyan};
  mixer[kColorToolbarButtonIconHovered] = {kCyanSoft};
  mixer[kColorToolbarButtonIconInactive] = {SkColorSetA(kCyan, 0x55)};
  mixer[kColorToolbarInkDropHover] = {kCyan};
  mixer[kColorToolbarSeparator] = {kLine};
  mixer[kColorToolbarContentAreaSeparator] = {kViolet};
  mixer[kColorToolbarTopSeparatorFrameActive] = {kLine};
  mixer[kColorBookmarkBarBackground] = {kBar};
  mixer[kColorBookmarkBarForeground] = {kText};
  mixer[kColorBookmarkButtonIcon] = {kCyan};
  mixer[kColorOmniboxResultsBackground] = {mix(p.page, p.a1, 0.06f)};
  mixer[kColorOmniboxResultsBackgroundHovered] = {mix(p.page, p.a1, 0.14f)};
  mixer[kColorOmniboxResultsBackgroundSelected] = {mix(p.page, p.a1, 0.2f)};
  mixer[kColorOmniboxResultsIcon] = {kCyan};
  mixer[kColorOmniboxResultsFocusIndicator] = {kCyan};
  mixer[ui::kColorFocusableBorderFocused] = {kCyan};
  mixer[kColorAvatarButtonHighlightDefault] = {kViolet};
  mixer[kColorAppMenuHighlightDefault] = {kViolet};
  mixer[kColorToolbarButtonBackgroundHighlightedDefault] = {SkColorSetA(kViolet, 0x55)};
}

'@
Replace-Once "chrome\browser\ui\color\chrome_color_mixers.cc" "  AddNativeChromeColorMixer(provider, key);`n" "  AddNativeChromeColorMixer(provider, key);`n  AddHaloColorMixer(provider, key);  // HALO`n"
Replace-Once "chrome\browser\ui\color\chrome_color_mixers.cc" "#include `"ui/color/color_provider_utils.h`"" "#include `"chrome/browser/browser_process.h`"`n#include `"chrome/browser/ui/color/chrome_color_id.h`"`n#include `"components/prefs/pref_service.h`"`n#include `"third_party/skia/include/core/SkColor.h`"`n#include `"ui/color/color_id.h`"`n#include `"ui/color/color_mixer.h`"`n#include `"ui/color/color_provider.h`"`n#include `"ui/color/color_provider_key.h`"`n#include `"ui/color/color_recipe.h`"`n#include `"ui/gfx/color_utils.h`"`n#include `"base/strings/string_number_conversions.h`"`n#include `"ui/color/color_provider_utils.h`""
#     a) le thème choisi, gardé pour tout le navigateur (Local State)
Replace-Once "chrome\browser\prefs\browser_prefs.cc" "void RegisterLocalState(PrefRegistrySimple* registry) {`n" "void RegisterLocalState(PrefRegistrySimple* registry) {`n  registry->RegisterStringPref(`"halo.theme`", `"neon`");  // HALO: Patch 13`n"
#     b) le module Halo change de thème (clé « theme », ou « barTheme » écrite à chaque démarrage)
Insert-Before "extensions\browser\api\storage\storage_frontend.cc" "void StorageFrontend::OnSettingsChanged(" @'
// HALO: appele quand le module Halo change de theme (branche par component_loader.cc)
base::RepeatingCallback<void(content::BrowserContext*, const std::string&)>&
HaloThemeChangedCallback();
base::RepeatingCallback<void(content::BrowserContext*, const std::string&)>&
HaloThemeChangedCallback() {
  static base::NoDestructor<base::RepeatingCallback<void(
      content::BrowserContext*, const std::string&)>>
      halo_callback;
  return *halo_callback;
}

// HALO: commandes du module Halo (cle « haloCmd » {c, a} : « maj », « relancer », « importListe »,
// « import »), Patch 22. Le dernier argument ecrit le resultat dans le stockage du module.
base::RepeatingCallback<void(content::BrowserContext*, const std::string&,
                            const std::string&,
                            base::OnceCallback<void(std::string, base::DictValue)>)>&
HaloCommandCallback();
base::RepeatingCallback<void(content::BrowserContext*, const std::string&,
                            const std::string&,
                            base::OnceCallback<void(std::string, base::DictValue)>)>&
HaloCommandCallback() {
  static base::NoDestructor<base::RepeatingCallback<void(content::BrowserContext*, const std::string&,
                            const std::string&,
                            base::OnceCallback<void(std::string, base::DictValue)>)>>
      halo_callback;
  return *halo_callback;
}

// HALO: resultat d'une commande -> stockage du module Halo (cle `key`, avec l'heure « at »)
static void HaloWriteResult(base::WeakPtr<StorageFrontend> frontend,
                            content::BrowserContext* context,
                            const ExtensionId& extension_id,
                            std::string key,
                            base::DictValue result) {
  if (!frontend) {
    return;  // profil ferme entre-temps
  }
  scoped_refptr<const Extension> halo_core = base::WrapRefCounted(
      ExtensionRegistry::Get(context)->enabled_extensions().GetByID(
          extension_id));
  if (!halo_core) {
    return;
  }
  result.Set("at", base::Time::Now().InMillisecondsFSinceUnixEpoch());
  base::DictValue values;
  values.Set(key, std::move(result));
  frontend->Set(std::move(halo_core), StorageAreaNamespace::kLocal,
                std::move(values), base::DoNothing());
}

'@
Replace-Once "extensions\browser\api\storage\storage_frontend.cc" "  DCHECK_CURRENTLY_ON(BrowserThread::UI);`n  TRACE_EVENT1(`"browser`", `"StorageFrontend::OnSettingsChanged`", `"extension_id`",`n               extension_id);`n" @'
  DCHECK_CURRENTLY_ON(BrowserThread::UI);
  TRACE_EVENT1("browser", "StorageFrontend::OnSettingsChanged", "extension_id",
               extension_id);

  // HALO: theme de la barre du haut
  if (extension_id == "miefahhbeccjbcphkajpnohlhmecagdm" &&
      storage_area == StorageAreaNamespace::kLocal && changes.is_dict() &&
      HaloThemeChangedCallback()) {
    const auto& halo_changes = changes.GetDict();
    std::string halo_theme;
    if (const std::string* v =
            halo_changes.FindStringByDottedPath("theme.newValue")) {
      halo_theme = *v;
    }
    if (const std::string* v =
            halo_changes.FindStringByDottedPath("barTheme.newValue.t")) {
      halo_theme = *v;
    }
    if (!halo_theme.empty()) {
      HaloThemeChangedCallback().Run(browser_context_, halo_theme);
    }
    if (const std::string* halo_cmd =
            halo_changes.FindStringByDottedPath("haloCmd.newValue.c")) {
      const std::string* halo_arg =
          halo_changes.FindStringByDottedPath("haloCmd.newValue.a");
      if (HaloCommandCallback()) {
        HaloCommandCallback().Run(
            browser_context_, *halo_cmd, halo_arg ? *halo_arg : std::string(),
            base::BindOnce(&HaloWriteResult, weak_factory_.GetWeakPtr(),
                           base::Unretained(browser_context_.get()), extension_id));
      }
    }
  }
'@
$f = "extensions\browser\api\storage\storage_frontend.cc"
$t = Read-Src $f
Write-Src $f $t.Replace('#include "extensions/browser/event_router.h"', "#include `"base/functional/callback.h`"`n#include `"base/no_destructor.h`"`n#include `"base/time/time.h`"`n#include `"extensions/browser/event_router.h`"")
#     c) le navigateur applique le thème : couleurs redessinées, mode clair pour « Clair », sombre sinon
Insert-Before "chrome\browser\extensions\component_loader.cc" "ExtensionId ComponentLoader::AddOrReplace(const base::FilePath& path) {" @'
// HALO: storage_frontend.cc
base::RepeatingCallback<void(content::BrowserContext*, const std::string&)>&
HaloThemeChangedCallback();

// HALO: le theme choisi dans le module Halo s'applique aussi a la barre du haut
static void HaloApplyTheme(content::BrowserContext* context,
                           const std::string& theme) {
  PrefService* local_state =
      g_browser_process ? g_browser_process->local_state() : nullptr;
  if (!local_state || theme.size() > 16) {
    return;
  }
  if (local_state->GetString("halo.theme") == theme) {
    return;  // deja applique (ecriture a chaque demarrage)
  }
  local_state->SetString("halo.theme", theme);
  Profile* profile = Profile::FromBrowserContext(context)->GetOriginalProfile();
  if (ThemeService* theme_service = ThemeServiceFactory::GetForProfile(profile)) {
    theme_service->SetBrowserColorScheme(
        theme == "clair" ? ThemeService::BrowserColorScheme::kLight
                         : ThemeService::BrowserColorScheme::kDark);
  }
  ui::ColorProviderManager::Get().ResetColorProviderCache();
  ui::NativeTheme::GetInstanceForNativeUi()->NotifyOnNativeThemeUpdated();
}

// HALO (Patch 22) : storage_frontend.cc
base::RepeatingCallback<void(content::BrowserContext*, const std::string&,
                            const std::string&,
                            base::OnceCallback<void(std::string, base::DictValue)>)>&
HaloCommandCallback();

// HALO: <dossier de Halo>\HaloMaj.exe --maj (le programme de la tache Windows), attend la fin.
// -1 : programme absent (Halo pas installe par Halo-setup.exe), -2 : lancement impossible.
static int HaloRunUpdater() {
  base::FilePath exe_dir;
  if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) {
    return -1;
  }
  const base::FilePath updater =
      exe_dir.DirName().Append(FILE_PATH_LITERAL("HaloMaj.exe"));
  if (!base::PathExists(updater)) {
    return -1;
  }
  base::CommandLine command_line(updater);
  command_line.AppendSwitch("maj");
  base::LaunchOptions options;
  options.start_hidden = true;
  base::Process process = base::LaunchProcess(command_line, options);
  if (!process.IsValid()) {
    return -2;
  }
  int code = -3;
  if (!process.WaitForExitWithTimeout(base::Minutes(30), &code)) {
    return -3;
  }
  return code;
}

// HALO (Patch 23) : import des favoris et de l'historique d'un autre navigateur (ecran de bienvenue).
// Lit directement les fichiers « Bookmarks » (JSON) et « History » (SQLite, copie temporaire) du
// profil choisi, puis les ajoute avec ProfileWriter, comme les importeurs de Chromium.
struct HaloImportSource {
  const char* id;
  const char* name;
  int base_dir;  // base::DIR_LOCAL_APP_DATA ou base::DIR_ROAMING_APP_DATA
  const base::FilePath::CharType* relative;
  bool profile_in_root;  // Opera : le profil est le dossier lui-meme
};
constexpr HaloImportSource kHaloImportSources[] = {
    {"chrome", "Google Chrome", base::DIR_LOCAL_APP_DATA,
     FILE_PATH_LITERAL("Google\\Chrome\\User Data"), false},
    {"edge", "Microsoft Edge", base::DIR_LOCAL_APP_DATA,
     FILE_PATH_LITERAL("Microsoft\\Edge\\User Data"), false},
    {"brave", "Brave", base::DIR_LOCAL_APP_DATA,
     FILE_PATH_LITERAL("BraveSoftware\\Brave-Browser\\User Data"), false},
    {"vivaldi", "Vivaldi", base::DIR_LOCAL_APP_DATA,
     FILE_PATH_LITERAL("Vivaldi\\User Data"), false},
    {"opera", "Opera", base::DIR_ROAMING_APP_DATA,
     FILE_PATH_LITERAL("Opera Software\\Opera Stable"), true},
    {"operagx", "Opera GX", base::DIR_ROAMING_APP_DATA,
     FILE_PATH_LITERAL("Opera Software\\Opera GX Stable"), true},
};

static const HaloImportSource* HaloFindImportSource(std::string_view id) {
  for (const HaloImportSource& source : kHaloImportSources) {
    if (id == source.id) {
      return &source;
    }
  }
  return nullptr;
}

static base::FilePath HaloImportRoot(const HaloImportSource& source) {
  // tests automatiques (08-tester.ps1) : faux dossier « Chrome », jamais les vraies donnees
  if (std::string_view(source.id) == "chrome") {
    std::optional<std::string> test_dir =
        base::Environment::Create()->GetVar("HALO_IMPORT_TEST_DIR");
    if (test_dir && !test_dir->empty()) {
      return base::FilePath::FromUTF8Unsafe(*test_dir);
    }
  }
  base::FilePath base_dir;
  if (!base::PathService::Get(source.base_dir, &base_dir)) {
    return base::FilePath();
  }
  return base_dir.Append(source.relative);
}

// nom de dossier de profil sur (pas de chemin, pas de « .. »)
static bool HaloSafeProfileDir(const std::string& dir) {
  return dir.size() < 64 && dir.find_first_of("\\/:*?\"<>|") == std::string::npos &&
         dir != "." && dir != "..";
}

static base::FilePath HaloProfileDir(const HaloImportSource& source,
                                     const std::string& dir) {
  const base::FilePath root = HaloImportRoot(source);
  if (root.empty() || dir.empty()) {
    return root;
  }
  return root.AppendASCII(dir);
}

static base::Time HaloTimeFromChromium(std::string_view microseconds) {
  int64_t value = 0;
  if (!base::StringToInt64(microseconds, &value) || value <= 0) {
    return base::Time::Now();
  }
  return base::Time::FromDeltaSinceWindowsEpoch(base::Microseconds(value));
}

// parcourt un dossier du fichier Bookmarks ; les dossiers vides sont gardes
static void HaloWalkBookmarks(
    const base::DictValue& folder,
    bool in_toolbar,
    std::vector<std::u16string>* path,
    std::vector<user_data_importer::ImportedBookmarkEntry>* out) {
  const base::ListValue* children = folder.FindList("children");
  if (!children) {
    return;
  }
  for (const base::Value& child_value : *children) {
    const base::DictValue* child = child_value.GetIfDict();
    if (!child || out->size() >= 50000) {
      continue;
    }
    const std::string* type = child->FindString("type");
    const std::string* name = child->FindString("name");
    const std::string* added = child->FindString("date_added");
    const std::u16string title =
        name ? base::UTF8ToUTF16(*name) : std::u16string();
    if (type && *type == "url") {
      const std::string* url = child->FindString("url");
      const GURL gurl(url ? *url : std::string());
      if (!gurl.is_valid() || !gurl.SchemeIsHTTPOrHTTPS()) {
        continue;
      }
      user_data_importer::ImportedBookmarkEntry entry;
      entry.in_toolbar = in_toolbar;
      entry.is_folder = false;
      entry.url = gurl;
      entry.path = *path;
      entry.title = title;
      entry.creation_time =
          added ? HaloTimeFromChromium(*added) : base::Time::Now();
      out->push_back(std::move(entry));
    } else if (type && *type == "folder") {
      const size_t before = out->size();
      path->push_back(title);
      HaloWalkBookmarks(*child, in_toolbar, path, out);
      path->pop_back();
      if (out->size() == before) {
        user_data_importer::ImportedBookmarkEntry entry;
        entry.in_toolbar = in_toolbar;
        entry.is_folder = true;
        entry.path = *path;
        entry.title = title;
        entry.creation_time =
            added ? HaloTimeFromChromium(*added) : base::Time::Now();
        out->push_back(std::move(entry));
      }
    }
  }
}

static std::vector<user_data_importer::ImportedBookmarkEntry> HaloReadBookmarks(
    const base::FilePath& profile_dir) {
  std::vector<user_data_importer::ImportedBookmarkEntry> entries;
  std::string json;
  if (!base::ReadFileToStringWithMaxSize(
          profile_dir.Append(FILE_PATH_LITERAL("Bookmarks")), &json,
          64 * 1024 * 1024)) {
    return entries;
  }
  std::optional<base::DictValue> root =
      base::JSONReader::ReadDict(json, base::JSON_PARSE_RFC);
  const base::DictValue* roots = root ? root->FindDict("roots") : nullptr;
  if (!roots) {
    return entries;
  }
  std::vector<std::u16string> path;
  if (const base::DictValue* bar = roots->FindDict("bookmark_bar")) {
    // ProfileWriter saute le 1er dossier du chemin des favoris de la barre
    // (le nom de la barre, comme pour Firefox) : sans lui, les sous-dossiers seraient perdus
    path.push_back(u"Barre de favoris");
    HaloWalkBookmarks(*bar, true, &path, &entries);
    path.pop_back();
  }
  for (const char* key : {"other", "synced", "custom_root.userRoot",
                          "custom_root.unsorted"}) {
    if (const base::DictValue* folder = roots->FindDictByDottedPath(key)) {
      HaloWalkBookmarks(*folder, false, &path, &entries);
    }
  }
  return entries;
}

// historique : copie temporaire du fichier (il est verrouille si le navigateur est ouvert)
static history::URLRows HaloReadHistory(const base::FilePath& profile_dir,
                                        bool* locked) {
  history::URLRows rows;
  *locked = false;
  const base::FilePath source = profile_dir.Append(FILE_PATH_LITERAL("History"));
  if (!base::PathExists(source)) {
    return rows;
  }
  base::FilePath copy;
  if (!base::CreateTemporaryFile(&copy)) {
    return rows;
  }
  if (!base::CopyFile(source, copy)) {
    *locked = true;
    base::DeleteFile(copy);
    return rows;
  }
  {
    sql::Database db("FirefoxImporter");
    if (db.Open(copy)) {
      sql::Statement statement(db.GetUniqueStatement(
          "SELECT url, title, visit_count, typed_count, last_visit_time "
          "FROM urls WHERE hidden = 0 AND last_visit_time > 0 "
          "ORDER BY last_visit_time DESC LIMIT 20000"));
      while (statement.Step()) {
        const GURL url(statement.ColumnString(0));
        if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS()) {
          continue;
        }
        history::URLRow row(url);
        row.set_title(statement.ColumnString16(1));
        row.set_visit_count(std::max(1, statement.ColumnInt(2)));
        row.set_typed_count(statement.ColumnInt(3));
        row.set_last_visit(base::Time::FromDeltaSinceWindowsEpoch(
            base::Microseconds(statement.ColumnInt64(4))));
        rows.push_back(std::move(row));
      }
    }
  }
  base::DeleteFile(copy);
  return rows;
}

static int HaloCountUrls(
    const std::vector<user_data_importer::ImportedBookmarkEntry>& entries) {
  int count = 0;
  for (const auto& entry : entries) {
    count += entry.is_folder ? 0 : 1;
  }
  return count;
}

// liste des navigateurs et profils trouves sur ce PC (pour l'ecran de bienvenue)
static base::DictValue HaloListImportSources() {
  base::ListValue found;
  for (const HaloImportSource& source : kHaloImportSources) {
    const base::FilePath root = HaloImportRoot(source);
    if (root.empty() || !base::DirectoryExists(root)) {
      continue;
    }
    // profils : Local State > profile.info_cache (nom affiche), sinon « Default »
    std::vector<std::pair<std::string, std::string>> profiles;
    std::string local_state;
    if (base::ReadFileToStringWithMaxSize(
            root.Append(FILE_PATH_LITERAL("Local State")), &local_state,
            16 * 1024 * 1024)) {
      std::optional<base::DictValue> state =
          base::JSONReader::ReadDict(local_state, base::JSON_PARSE_RFC);
      const base::DictValue* cache =
          state ? state->FindDictByDottedPath("profile.info_cache") : nullptr;
      if (cache) {
        for (const auto [dir, info] : *cache) {
          const std::string* name =
              info.is_dict() ? info.GetDict().FindString("name") : nullptr;
          if (HaloSafeProfileDir(dir)) {
            profiles.emplace_back(dir, name ? *name : dir);
          }
        }
      }
    }
    if (source.profile_in_root) {
      profiles.emplace_back("", "");
    }
    if (profiles.empty()) {
      profiles.emplace_back("Default", "");
    }
    for (const auto& [dir, name] : profiles) {
      const base::FilePath profile_dir = HaloProfileDir(source, dir);
      const bool has_bookmarks =
          base::PathExists(profile_dir.Append(FILE_PATH_LITERAL("Bookmarks")));
      const bool has_history =
          base::PathExists(profile_dir.Append(FILE_PATH_LITERAL("History")));
      if (!has_bookmarks && !has_history) {
        continue;
      }
      base::DictValue item;
      item.Set("id", std::string(source.id) + "|" + dir);
      item.Set("nav", source.name);
      item.Set("profil", name);
      item.Set("favoris", HaloCountUrls(HaloReadBookmarks(profile_dir)));
      item.Set("historique", has_history);
      found.Append(std::move(item));
    }
  }
  base::DictValue result;
  result.Set("navs", std::move(found));
  return result;
}

struct HaloImportData {
  std::string name;
  bool history_only = false;  // 2e essai apres « ferme le navigateur » : pas de favoris en double
  std::vector<user_data_importer::ImportedBookmarkEntry> bookmarks;
  history::URLRows history;
  bool history_locked = false;
  bool found = false;
};

// argument : « navigateur|dossier du profil » ou « navigateur|dossier|h » (historique seulement)
static HaloImportData HaloReadImport(const std::string& arg) {
  HaloImportData data;
  const size_t bar = arg.find('|');
  const HaloImportSource* source =
      bar == std::string::npos ? nullptr
                               : HaloFindImportSource(arg.substr(0, bar));
  std::string dir =
      bar == std::string::npos ? std::string() : arg.substr(bar + 1);
  if (dir.size() >= 2 && dir.ends_with("|h")) {
    data.history_only = true;
    dir.resize(dir.size() - 2);
  }
  if (!source || !HaloSafeProfileDir(dir)) {
    return data;
  }
  const base::FilePath profile_dir = HaloProfileDir(*source, dir);
  if (profile_dir.empty() || !base::DirectoryExists(profile_dir)) {
    return data;
  }
  data.found = true;
  data.name = source->name;
  if (!data.history_only) {
    data.bookmarks = HaloReadBookmarks(profile_dir);
  }
  data.history = HaloReadHistory(profile_dir, &data.history_locked);
  return data;
}

static void HaloFinishImport(
    const base::FilePath& profile_path,
    base::OnceCallback<void(std::string, base::DictValue)> done,
    HaloImportData data) {
  base::DictValue result;
  ProfileManager* profile_manager =
      g_browser_process ? g_browser_process->profile_manager() : nullptr;
  Profile* profile = profile_manager
                         ? profile_manager->GetProfileByPath(profile_path)
                         : nullptr;
  if (!profile || !data.found) {
    result.Set("ok", false);
    std::move(done).Run("importRes", std::move(result));
    return;
  }
  auto writer = base::MakeRefCounted<ProfileWriter>(profile);
  int bookmark_count = 0;
  if (!data.bookmarks.empty() && writer->BookmarkModelIsLoaded()) {
    bookmark_count = HaloCountUrls(data.bookmarks);
    writer->AddBookmarks(data.bookmarks,
                         (g_browser_process->GetApplicationLocale().starts_with("fr")
                              ? u"Import\u00e9 de "
                              : u"Imported from ") +
                             base::UTF8ToUTF16(data.name));
    profile->GetPrefs()->SetBoolean(bookmarks::prefs::kShowBookmarkBar, true);
  }
  const int history_count = static_cast<int>(data.history.size());
  writer->AddHistoryPage(data.history, history::SOURCE_FIREFOX_IMPORTED);
  result.Set("ok", true);
  result.Set("nav", data.name);
  result.Set("favoris", bookmark_count);
  result.Set("historique", history_count);
  result.Set("historiqueVerrouille", data.history_locked);
  std::move(done).Run("importRes", std::move(result));
}

static void HaloReplyUpdate(
    base::OnceCallback<void(std::string, base::DictValue)> done,
    int code) {
  base::DictValue result;
  result.Set("code", code);
  std::move(done).Run("majStatus", std::move(result));
}

static void HaloRunCommand(
    content::BrowserContext* context,
    const std::string& command,
    const std::string& arg,
    base::OnceCallback<void(std::string, base::DictValue)> done) {
  const base::TaskTraits blocking(base::MayBlock(),
                                  base::TaskPriority::USER_VISIBLE);
  if (command == "maj") {
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE,
        {base::MayBlock(), base::WithBaseSyncPrimitives(),
         base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&HaloRunUpdater),
        base::BindOnce(&HaloReplyUpdate, std::move(done)));
  } else if (command == "relancer") {
    chrome::AttemptRestart();  // rouvre les onglets, applique la nouvelle version
  } else if (command == "importListe") {
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, blocking, base::BindOnce(&HaloListImportSources),
        base::BindOnce(
            [](base::OnceCallback<void(std::string, base::DictValue)> reply,
               base::DictValue list) {
              std::move(reply).Run("importListe", std::move(list));
            },
            std::move(done)));
  } else if (command == "import") {
    Profile* profile =
        Profile::FromBrowserContext(context)->GetOriginalProfile();
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, blocking, base::BindOnce(&HaloReadImport, arg),
        base::BindOnce(&HaloFinishImport, profile->GetPath(),
                       std::move(done)));
  }
}

'@
Replace-Once "chrome\browser\extensions\component_loader.cc" "  // HALO: composant Halo (accueil, reglages, raccourcis), <chrome.exe>\halo_extensions\halo-core`n" "  // HALO: composant Halo (accueil, reglages, raccourcis), <chrome.exe>\halo_extensions\halo-core`n  HaloThemeChangedCallback() = base::BindRepeating(&HaloApplyTheme);`n  HaloCommandCallback() = base::BindRepeating(&HaloRunCommand);`n"
$f = "chrome\browser\extensions\component_loader.cc"
$t = Read-Src $f
Write-Src $f $t.Replace('#include "chrome/browser/profiles/profile.h"', "#include `"chrome/browser/profiles/profile.h`"`n#include `"base/command_line.h`"`n#include `"base/process/launch.h`"`n#include `"base/process/process.h`"`n#include `"base/task/thread_pool.h`"`n#include `"base/json/json_reader.h`"`n#include `"base/environment.h`"`n#include `"base/strings/string_number_conversions.h`"`n#include `"base/strings/utf_string_conversions.h`"`n#include `"chrome/browser/importer/profile_writer.h`"`n#include `"chrome/browser/profiles/profile_manager.h`"`n#include `"components/bookmarks/common/bookmark_pref_names.h`"`n#include `"components/history/core/browser/history_types.h`"`n#include `"components/history/core/browser/url_row.h`"`n#include `"components/user_data_importer/common/imported_bookmark_entry.h`"`n#include `"sql/database.h`"`n#include `"sql/statement.h`"`n#include `"chrome/browser/lifetime/application_lifetime.h`"`n#include `"chrome/browser/themes/theme_service.h`"`n#include `"chrome/browser/themes/theme_service_factory.h`"`n#include `"components/prefs/pref_service.h`"`n#include `"ui/color/color_provider_manager.h`"`n#include `"ui/native_theme/native_theme.h`"")

# --- Patch 14 : pas de bandeau "Les clés API Google sont manquantes" (Halo n'utilise pas la synchro Google)
Replace-Once "chrome\browser\ui\startup\infobar_utils.cc" "  if (!google_apis::HasAPIKeyConfigured()) {" "  static const bool kHaloApiKeysInfoBar = false;  // HALO`n  if (kHaloApiKeysInfoBar && !google_apis::HasAPIKeyConfigured()) {"

# --- Patch 15 : pas de bandeaux "lancer Halo au démarrage de Windows", "navigateur par défaut",
#     "épingler à la barre des tâches" ni "PDF" (réglables dans les paramètres)
Replace-Once "chrome\browser\ui\startup\infobar_utils.cc" "    startup_launch_manager->MaybeShowInfoBars();" "    static const bool kHaloStartupLaunchInfoBar = false;  // HALO`n    if (kHaloStartupLaunchInfoBar) {`n      startup_launch_manager->MaybeShowInfoBars();`n    }"
Replace-Once "chrome\browser\ui\startup\infobar_utils.cc" "  if (is_first_run == chrome::startup::IsFirstRun::kNo) {" "  static const bool kHaloDefaultBrowserPrompts = false;  // HALO`n  if (kHaloDefaultBrowserPrompts &&`n      is_first_run == chrome::startup::IsFirstRun::kNo) {"

# --- Patch 16 : bouclier et Réglages Halo toujours épinglés dans la barre, dans tous les profils
#     (comme le bouclier de Brave : ce ne sont pas des extensions qu'on épingle ou non)
Replace-Once "chrome\browser\ui\toolbar\toolbar_actions_model.cc" "  return management->GetForcePinnedList().contains(action_id);`n}" "  return management->GetForcePinnedList().contains(action_id) ||`n         action_id == `"imieocpgjlpfkejjgiopifjhndgfnhbd`" ||  // HALO: bouclier`n         action_id == `"miefahhbeccjbcphkajpnohlhmecagdm`";    // HALO: reglages`n}"
Replace-Once "chrome\browser\ui\toolbar\toolbar_actions_model.cc" "  // TODO(pbos): Make sure that the pinned IDs are pruned from ExtensionPrefs on" "  // HALO: bouclier puis Reglages Halo, toujours en tete des icones epinglees`n  for (const char* halo_id :`n       {`"miefahhbeccjbcphkajpnohlhmecagdm`", `"imieocpgjlpfkejjgiopifjhndgfnhbd`"}) {`n    std::erase(pinned, std::string(halo_id));`n    pinned.insert(pinned.begin(), halo_id);`n  }`n`n  // TODO(pbos): Make sure that the pinned IDs are pruned from ExtensionPrefs on"

# --- Patch 17 : réglages anti-pistage par défaut pour TOUS les profils (pas seulement le premier)
Replace-Once "components\content_settings\core\browser\cookie_settings.cc" "      static_cast<int>(CookieControlsMode::kIncognitoOnly)," "      static_cast<int>(CookieControlsMode::kBlockThirdParty),  // HALO: cookies tiers bloques"
Replace-Once "chrome\browser\preloading\preloading_prefs.cc" "      static_cast<int>(NetworkPredictionOptions::kDefault)," "      static_cast<int>(NetworkPredictionOptions::kDisabled),  // HALO: pas de prechargement"
Replace-Once "chrome\browser\net\profile_network_context_service.cc" "  registry->RegisterBooleanPref(embedder_support::kAlternateErrorPagesEnabled,`n                                true);" "  registry->RegisterBooleanPref(embedder_support::kAlternateErrorPagesEnabled,`n                                false);  // HALO: pas de suggestions Google"
Replace-Once "chrome\browser\chrome_content_browser_client.cc" "  registry->RegisterBooleanPref(prefs::kEnableHyperlinkAuditing, true);" "  registry->RegisterBooleanPref(prefs::kEnableHyperlinkAuditing, false);  // HALO: pas de ping"
Replace-Once "chrome\browser\ui\browser_ui_prefs.cc" "      prefs::kEnableDoNotTrack, false," "      prefs::kEnableDoNotTrack, true,  // HALO"
Replace-Once "chrome\browser\ui\browser_ui_prefs.cc" "      prefs::kHttpsOnlyModeEnabled, false," "      prefs::kHttpsOnlyModeEnabled, true,  // HALO: HTTPS automatique"

# --- Patch 18 : numéro de version de Halo (PATCH = numéro de mise à jour de Halo).
#     À augmenter à chaque nouvel installateur, sinon l'installeur ne remplace pas une version identique.
#     Halo 1.0.0 = 159.0.8154.58 ; 1.0.1 = .59 ; 1.0.2 = .60 ; 1.0.3 = .61 ; 1.0.4 = .62 ; 1.0.5 = .63 ; 1.0.6 = .64 ; 1.0.7 = .65 ; 1.0.8 = .66 ; 1.0.9 = .67 ; 1.0.10 = .68 ; 1.0.11 = .69 ; 1.0.12 = .70
Replace-Once "chrome\VERSION" "PATCH=58" "PATCH=73"

# --- Patch 19 : menu "pièce de puzzle" sans crash quand il ne contient que les modules Halo (cachés, Patch 2).
#     Chromium refermait le menu "vide" avant même de l'avoir créé -> plantage. On l'affiche quand même
#     (avec "Gérer les extensions"), et on ignore les mises à jour des modules Halo cachés.
Replace-Once "chrome\browser\ui\views\extensions\extensions_menu_delegate_desktop.cc" "  if (main_page->GetMenuEntries().empty()) {`n    CloseBubble();" "  // HALO: menu vide (modules Halo caches) : on ne ferme que s'il est deja affiche`n  if (main_page->GetMenuEntries().empty() && bubble_contents_ &&`n      bubble_contents_->GetWidget()) {`n    CloseBubble();"
Replace-Once "chrome\browser\ui\extensions\extensions_menu_view_model.cc" "  std::optional<int> index = GetActionIndex(action_id);`n  CHECK(index);`n`n  // Notify observers.`n  for (Observer& observer : observers_) {`n    observer.OnActionUpdated(" "  std::optional<int> index = GetActionIndex(action_id);`n  if (!index) {`n    return;  // HALO: module Halo cache du menu`n  }`n`n  // Notify observers.`n  for (Observer& observer : observers_) {`n    observer.OnActionUpdated("
Replace-Once "chrome\browser\ui\extensions\extensions_menu_view_model.cc" "  // Ignore if the extension already has an active request.`n  if (std::ranges::find(host_access_requests_, extension_id) !=`n      host_access_requests_.end()) {`n    return;`n  }`n`n  AddHostAccessRequest(extension_id);" "  // Ignore if the extension already has an active request.`n  if (std::ranges::find(host_access_requests_, extension_id) !=`n      host_access_requests_.end()) {`n    return;`n  }`n`n  if (!GetActionIndex(extension_id)) {`n    return;  // HALO: module Halo cache du menu`n  }`n`n  AddHostAccessRequest(extension_id);"

# --- Patch 20 : protections vie privée de Halo 1.0.4, par défaut dans tous les profils
#  a) WebRTC : pas de fuite de l'adresse IP locale / réelle (même derrière un VPN), comme Brave
Replace-Once "chrome\browser\ui\browser_ui_prefs.cc" "  registry->RegisterStringPref(prefs::kWebRTCIPHandlingPolicy,`n                               blink::kWebRTCIPHandlingDefault);" "  registry->RegisterStringPref(prefs::kWebRTCIPHandlingPolicy,`n                               blink::kWebRTCIPHandlingDefaultPublicInterfaceOnly);  // HALO"
#  b) DNS sécurisé : si le fournisseur d'accès n'a pas de DNS chiffré, Halo chiffre via Quad9
#     (sans pistage) au lieu de Google ; en cas d'échec (wifi d'hôtel…) retour au DNS normal.
Replace-Once "net\base\features.cc" "BASE_FEATURE(kDohFallbackAllowedWithLocalNameservers,`n             base::FEATURE_DISABLED_BY_DEFAULT);" "BASE_FEATURE(kDohFallbackAllowedWithLocalNameservers,`n             base::FEATURE_ENABLED_BY_DEFAULT);  // HALO: box internet = DNS local"
Replace-Once "net\dns\public\doh_provider_entry.cc" "MAKE_STATIC_STORAGE_BASE_FEATURE(kDohProviderQuad9Secure,`n                                            base::FEATURE_DISABLED_BY_DEFAULT)" "MAKE_STATIC_STORAGE_BASE_FEATURE(kDohProviderQuad9Secure,`n                                            base::FEATURE_ENABLED_BY_DEFAULT /* HALO */)"
Replace-Once "chrome\browser\net\stub_resolver_config_reader.cc" "    return doh_config_source.AutomaticModeFallbackToDohEnabled();`n  }`n`n  return false;" "    return doh_config_source.AutomaticModeFallbackToDohEnabled();`n  }`n`n  return true;  // HALO: DNS chiffre meme si le fournisseur d'acces n'en propose pas"
Replace-Once "chrome\browser\net\stub_resolver_config_reader.cc" "  return {net::IPEndPoint(net::IPAddress(8, 8, 8, 8)," "  return {net::IPEndPoint(net::IPAddress(9, 9, 9, 9),  // HALO: Quad9, pas Google"
#  c) Notifications : plus de fenêtre « Ce site veut vous envoyer des notifications »,
#     juste une petite cloche dans la barre d'adresse (on peut toujours accepter)
Replace-Once "chrome\browser\permissions\quiet_notification_permission_ui_state.cc" "  registry->RegisterBooleanPref(prefs::kEnableQuietNotificationPermissionUi,`n                                /*default_value=*/false);" "  registry->RegisterBooleanPref(prefs::kEnableQuietNotificationPermissionUi,`n                                /*default_value=*/true);  // HALO"
#     + pas de « suggestions intelligentes » (CPSS, service de prédiction de Google) : incompatible
#       avec le mode discret (la page Paramètres plantait sinon), et ça n'envoie rien à Google.
Replace-Once "chrome\browser\permissions\quiet_notification_permission_ui_state.cc" "  registry->RegisterBooleanPref(prefs::kEnableNotificationCPSS,`n                                /*default_value=*/true);" "  registry->RegisterBooleanPref(prefs::kEnableNotificationCPSS,`n                                /*default_value=*/false);  // HALO"
Replace-Once "chrome\browser\permissions\quiet_notification_permission_ui_state.cc" "  registry->RegisterBooleanPref(prefs::kEnableGeolocationCPSS,`n                                /*default_value=*/true);" "  registry->RegisterBooleanPref(prefs::kEnableGeolocationCPSS,`n                                /*default_value=*/false);  // HALO"
#  d) Pub intégrée à Chrome (« Privacy Sandbox ») : sujets, enchères et mesure des pubs restent
#     coupés (valeurs par défaut) ; on coupe aussi le partage entre « sites associés ».
Replace-Once "components\privacy_sandbox\privacy_sandbox_prefs.cc" "      prefs::kPrivacySandboxRelatedWebsiteSetsEnabled, true," "      prefs::kPrivacySandboxRelatedWebsiteSetsEnabled, false,  // HALO"

# --- Patch 21 : pas de fonctions Google dans l'interface (1.0.5), comme Brave :
#     a) pas de connexion au compte Google dans le navigateur (synchro, « Services Google », menu du profil) ;
#        la connexion aux sites Google (Gmail, YouTube…) marche toujours normalement
Replace-Once "components\signin\internal\identity_manager\primary_account_manager.cc" "  registry->RegisterBooleanPref(prefs::kSigninAllowed, true);" "  registry->RegisterBooleanPref(prefs::kSigninAllowed, false);  // HALO: pas de compte Google dans le navigateur"
#     b) pas de page « IA dans Halo » (Gemini, Mode IA… : services Google)
Replace-Once "chrome\browser\ui\webui\settings\settings_ui.cc" "  html_source->AddBoolean(`"showAiPage`", !ai_settings_section.empty() ||`n                                            show_ai_features_section ||`n                                            enable_ai_mode_search);" "  html_source->AddBoolean(`"showAiPage`", false);  // HALO"
Replace-Once "chrome\browser\ui\webui\settings\settings_ui.cc" "    update.Set(`"showAiPage`", true);" "    update.Set(`"showAiPage`", false);  // HALO"
#     c) pas de raccourcis de recherche « @gemini » et « Mode IA de Google » (version +100 : retirés des profils existants)
Replace-Once "components\search_engines\template_url_starter_pack_data.cc" "    &bookmarks, &history, &tabs, &gemini, &page, &ai_mode,`n};" "    &bookmarks, &history, &tabs, &page,  // HALO: sans Gemini ni Mode IA de Google`n};`n[[maybe_unused]] const StarterPackEngine* halo_removed[] = {&gemini, &ai_mode};"
Replace-Once "components\search_engines\template_url_starter_pack_data.cc" "const int kCurrentDataVersion = 13;" "const int kCurrentDataVersion = 113;  // HALO: 13 + 100"
#     d) pas de Google Lens ni de « Poser une question à Google sur cette page » (menus, barre d'adresse)
Insert-Before "chrome\app\chrome_main_delegate.cc" "#if !defined(BUILDING_CHROME_RENDERER)`n  const bool is_browser = !command_line.HasSwitch(switches::kProcessType);" @'
#if !defined(BUILDING_CHROME_RENDERER)
  // HALO: fonctions Google coupees (Lens, « Poser une question a Google »)
  if (!command_line.HasSwitch(switches::kProcessType)) {
    base::CommandLine* halo_cl = base::CommandLine::ForCurrentProcess();
    std::string halo_off = halo_cl->GetSwitchValueASCII("disable-features");
    if (!halo_off.empty()) {
      halo_off += ",";
    }
    halo_off += "LensOverlay,ContextualTasks,ContextualTasksUpdatedEntryPoints";
    halo_cl->AppendSwitchASCII("disable-features", halo_off);
  }
#endif

'@
#     e) Paramètres > Moteur de recherche : les raccourcis @favoris, @historique… s'affichent en halo://
Replace-Once "chrome\browser\ui\webui\settings\search_engines_handler.cc" "  dict.Set(`"url`",`n           template_url->url_ref().DisplayURL(UIThreadSearchTermsData()));" @'
  std::u16string halo_display_url =
      template_url->url_ref().DisplayURL(UIThreadSearchTermsData());
  if (halo_display_url.starts_with(u"chrome://")) {  // HALO: halo://
    halo_display_url.replace(0, 6, u"halo");
  }
  dict.Set("url", halo_display_url);
'@
#     f) Paramètres et historique : liens vers des comptes / services Google masqués
Replace-Once "chrome\browser\resources\settings\privacy_page\security\security_page.html.ts" "<cr-link-row id=`"advancedProtectionProgramLink`" class=`"hr`"" "<cr-link-row id=`"advancedProtectionProgramLink`" class=`"hr`" hidden"
Replace-Once "chrome\browser\resources\settings\clear_browsing_data_dialog\clear_browsing_data_dialog.html.ts" "<cr-link-row id=`"manageOtherGoogleDataRow`"" "<cr-link-row id=`"manageOtherGoogleDataRow`" hidden"
foreach ($f in "chrome\browser\resources\settings\autofill_page\autofill_page.html.ts", "chrome\browser\resources\settings\autofill_page\autofill_page_v2.html.ts") {
  Replace-Once $f "<cr-link-row id=`"googleWalletButton`"" "<cr-link-row id=`"googleWalletButton`" hidden"
  Replace-Once $f "<cr-link-row id=`"googleAccountButton`"" "<cr-link-row id=`"googleAccountButton`" hidden"
}
Replace-Once "chrome\browser\resources\settings\appearance_page\appearance_page.ts" "JSON.parse(loadTimeData.getString('configurableSidePanelAlignments'));" "JSON.parse(loadTimeData.getString('configurableSidePanelAlignments'))`n              .filter((p: {label: string}) => !p.label.includes('Google'));  // HALO"
Replace-Once "chrome\browser\resources\history\app.ts" "    return this.unoPhase2FollowUpEnabled_ && this.shouldShowHistorySyncPromo_ &&" "    return false && this.unoPhase2FollowUpEnabled_ &&  // HALO: pas de compte Google`n        this.shouldShowHistorySyncPromo_ &&"

# --- Patch 10 : pages internes (Paramètres…) : logo et icône Halo, textes "Chrome" -> "Halo" en français
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "$Src\third_party\node\win\node.exe" }
& $node "$PSScriptRoot\halo-ui-patches.mjs" $Src
if ($LASTEXITCODE) { throw "halo-ui-patches a échoué" }

Write-Host "`nPatchs Halo appliqués." -ForegroundColor Green
