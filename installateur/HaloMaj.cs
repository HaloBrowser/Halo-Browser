// Halo V4 - mise à jour (HaloMaj.exe, petit programme à part, installé par Halo-setup.exe dans
// %LOCALAPPDATA%\Halo\HaloMaj.exe). Compilé deux fois par scripts\06-interface-setup.ps1 :
//   - seul, avec /define:HALOMAJ  -> HaloMaj.exe (rangé dans Halo-setup.exe comme ressource) ;
//   - dans Halo-setup.exe, qui l'installe (InstallUpdater) et écrit le journal.
//
// Pas de tâche Windows : c'est Halo, quand il est ouvert, qui lance « HaloMaj.exe --maj » (une fois par
// jour au plus, ou avec le bouton « Mettre à jour » ; module halo-core, update.js).
//   HaloMaj.exe --maj               regarde la dernière Release GitHub ; si elle est plus récente que le
//                                   Halo installé : télécharge Halo-setup.exe, vérifie son empreinte SHA-256
//                                   (donnée par GitHub), puis l'installe sans fenêtre (--silencieux).
//   HaloMaj.exe --maj --simulation  pareil, mais s'arrête avant d'installer
//     (tests : --telechargement=<dossier> --journal=<fichier>, pour ne rien écrire sur C:)
//   Codes de sortie (lus par Halo) : 0 à jour, 10 installée (redémarrer Halo), 11 une vérification
//   tourne déjà, 1 erreur (hors ligne, GitHub…), autre : échec de l'installation.
//
// Si Halo est ouvert pendant la mise à jour, Chromium la prépare à côté (new_chrome.exe) et l'applique
// quand Halo est fermé ; Halo propose alors « Redémarrer Halo ».
// Journal : %LOCALAPPDATA%\Halo\HaloMaj.log

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

namespace HaloSetup
{
#if HALOMAJ
    public static class Program
    {
        public static int Main(string[] args)
        {
            if (Array.IndexOf(args, "--maj") >= 0) return Maj.Run(args);
            return 2;   // rien à faire sans --maj
        }
    }
#endif

    public static class Maj
    {
        const string Api = "https://api.github.com/repos/HaloBrowser/Halo-Browser/releases/latest";
        const string DownloadPrefix = "https://github.com/HaloBrowser/Halo-Browser/releases/download/";
        const string Asset = "Halo-setup.exe";
        // ancienne tâche Windows (Halo 1.0.3 à 1.0.10), retirée à l'installation
        const string OldTaskName = "Halo - mise a jour";

        public static readonly string HaloDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Halo");
        public static readonly string ChromeExe = Path.Combine(HaloDir, @"Application\chrome.exe");
        public static readonly string UpdaterExe = Path.Combine(HaloDir, "HaloMaj.exe");
        static string LogFile = Path.Combine(HaloDir, "HaloMaj.log");
        static string DownloadDir = Path.Combine(Path.GetTempPath(), "HaloMaj");

        // ---------------------------------------------------------------- journal
        public static void Log(string msg)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(LogFile));
                var lines = new List<string>();
                if (File.Exists(LogFile)) lines.AddRange(File.ReadAllLines(LogFile, Encoding.UTF8));
                lines.Add(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + msg);
                if (lines.Count > 300) lines.RemoveRange(0, lines.Count - 300);
                File.WriteAllLines(LogFile, lines.ToArray(), new UTF8Encoding(false));
            }
            catch { }
        }

        static bool Has(string[] args, string a) { return Array.IndexOf(args, a) >= 0; }
        static string Opt(string[] args, string name)
        {
            foreach (var a in args) if (a.StartsWith(name + "=")) return a.Substring(name.Length + 1).Trim('"');
            return null;
        }

        // ---------------------------------------------------------------- versions
        // "v1.0.10" -> 1.0.10 ; null si ce n'est pas un numéro de version Halo
        public static Version Parse(string v)
        {
            var m = Regex.Match((v ?? "").Trim(), @"^v?(\d+)\.(\d+)\.(\d+)$");
            return m.Success ? new Version(int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value)) : null;
        }

        // Version de Halo installée : la plus récente des versions de Chromium présentes dans
        // Application\ (une mise à jour en attente compte déjà), lue dans halo-core\version.js.
        public static Version InstalledHalo()
        {
            string app = Path.GetDirectoryName(ChromeExe);
            Version best = null;
            string bestDir = null;
            if (!Directory.Exists(app)) return null;
            foreach (var d in Directory.GetDirectories(app))
            {
                Version cv;
                if (!Version.TryParse(Path.GetFileName(d), out cv)) continue;
                if (best == null || cv > best) { best = cv; bestDir = d; }
            }
            if (bestDir == null) return null;
            string js = Path.Combine(bestDir, @"halo_extensions\halo-core\version.js");
            if (!File.Exists(js)) return new Version(0, 0, 0);   // Halo trop ancien (avant 1.0.3)
            var m = Regex.Match(File.ReadAllText(js), "HALO_VERSION\\s*=\\s*\"([^\"]+)\"");
            return (m.Success ? Parse(m.Groups[1].Value) : null) ?? new Version(0, 0, 0);
        }

        // Codes de fin de l'installateur Chromium qui veulent dire « c'est installé »
        // (30 = Halo était ouvert : la nouvelle version s'appliquera à sa fermeture)
        public static bool InstallOk(int code) { return code == 0 || code == 1 || code == 2 || code == 3 || code == 30; }

#if !HALOMAJ
        // ---------------------------------------------------------------- installation de HaloMaj.exe
        // Appelé par l'installateur (fenêtre ou silencieux) une fois Halo installé.
        public static void InstallUpdater()
        {
            try
            {
                Directory.CreateDirectory(HaloDir);
                // 1. HaloMaj.exe (rangé dans Halo-setup.exe), seulement s'il a changé
                byte[] exe;
                using (var s = typeof(Maj).Assembly.GetManifestResourceStream("HaloMaj.exe"))
                using (var m = new MemoryStream()) { s.CopyTo(m); exe = m.ToArray(); }
                bool same = File.Exists(UpdaterExe) && new FileInfo(UpdaterExe).Length == exe.Length
                            && Convert.ToBase64String(File.ReadAllBytes(UpdaterExe)) == Convert.ToBase64String(exe);
                if (!same)
                {
                    string old = UpdaterExe + ".old";
                    try { if (File.Exists(old)) File.Delete(old); } catch { }
                    // HaloMaj.exe peut être ouvert (c'est lui qui a lancé cette mise à jour) : Windows permet
                    // de renommer un programme ouvert, pas de l'écraser ; l'ancien est effacé la fois suivante.
                    try { File.WriteAllBytes(UpdaterExe, exe); }
                    catch (IOException) { File.Move(UpdaterExe, old); File.WriteAllBytes(UpdaterExe, exe); }
                    catch (UnauthorizedAccessException) { File.Move(UpdaterExe, old); File.WriteAllBytes(UpdaterExe, exe); }
                }
                // 2. l'ancienne tâche Windows « toutes les 4 h » n'existe plus : Halo s'en charge quand il est ouvert
                int code = Run("schtasks.exe", "/Delete /F /TN \"" + OldTaskName + "\"");
                Log("Mise à jour par Halo installée (HaloMaj.exe" + (code == 0 ? ", ancienne tâche Windows retirée" : "") + ")");
            }
            catch (Exception e) { Log("Installation de HaloMaj.exe impossible : " + e.Message); }
        }
#endif

        static int Run(string exe, string arguments)
        {
            var psi = new ProcessStartInfo(exe, arguments) { UseShellExecute = false, CreateNoWindow = true };
            using (var p = Process.Start(psi)) { p.WaitForExit(); return p.ExitCode; }
        }

        // ---------------------------------------------------------------- --maj
        public static int Run(string[] args)
        {
            bool sim = Has(args, "--simulation");
            if (Opt(args, "--journal") != null) LogFile = Path.GetFullPath(Opt(args, "--journal"));
            if (Opt(args, "--telechargement") != null) DownloadDir = Path.GetFullPath(Opt(args, "--telechargement"));
            bool created;
            using (var mutex = new Mutex(true, "Local\\HaloMaj", out created))
            {
                if (!created) return 11;   // une vérification est déjà en cours
                try { return Check(sim); }
                catch (Exception e) { Log("Erreur : " + e.Message); return 1; }
            }
        }

        static int Check(bool sim)
        {
            try { File.Delete(UpdaterExe + ".old"); } catch { }
            if (!File.Exists(ChromeExe) && !sim) { Log("Halo n'est pas installé : rien à mettre à jour"); return 1; }

            Version installed = InstalledHalo();
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;

            // 1. dernière Release publiée sur GitHub (page publique : rien d'autre n'est envoyé)
            string json;
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.UserAgent] = "Halo-mise-a-jour";
                wc.Headers[HttpRequestHeader.Accept] = "application/vnd.github+json";
                wc.Encoding = Encoding.UTF8;
                json = wc.DownloadString(Api);
            }
            var rel = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
            string tag = rel.ContainsKey("tag_name") ? rel["tag_name"] as string : null;
            Version latest = Parse(tag);
            if (latest == null) { Log("Version GitHub illisible : " + tag); return 1; }
            if (installed != null && latest <= installed)
            {
                Log("Halo " + installed + " est à jour (dernière version : " + latest + ")");
                return 0;
            }

            // 2. le fichier d'installation, avec son empreinte SHA-256 donnée par GitHub
            string url = null, digest = null;
            long size = 0;
            var assets = rel.ContainsKey("assets") ? rel["assets"] as ArrayList : null;
            if (assets != null)
                foreach (Dictionary<string, object> a in assets)
                {
                    if (!Asset.Equals(a["name"] as string)) continue;
                    url = a["browser_download_url"] as string;
                    digest = a.ContainsKey("digest") ? a["digest"] as string : null;
                    size = Convert.ToInt64(a["size"]);
                }
            if (url == null || !url.StartsWith(DownloadPrefix + tag + "/", StringComparison.Ordinal))
            { Log("Halo " + latest + " : pas de " + Asset + " dans la Release"); return 1; }
            if (digest == null || !digest.StartsWith("sha256:"))
            { Log("Halo " + latest + " : empreinte SHA-256 absente, mise à jour refusée"); return 1; }
            string want = digest.Substring(7).ToLowerInvariant();

            Log("Nouvelle version : Halo " + latest + " (installée : " + (installed == null ? "?" : installed.ToString()) + "), téléchargement…");
            string dir = DownloadDir;
            Directory.CreateDirectory(dir);
            foreach (var f in Directory.GetFiles(dir)) { try { File.Delete(f); } catch { } }
            string setup = Path.Combine(dir, "Halo-setup-" + latest + ".exe");
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.UserAgent] = "Halo-mise-a-jour";
                wc.DownloadFile(url, setup + ".part");
            }
            string got;
            using (var s = File.OpenRead(setup + ".part"))
            using (var sha = SHA256.Create())
                got = BitConverter.ToString(sha.ComputeHash(s)).Replace("-", "").ToLowerInvariant();
            if (got != want || new FileInfo(setup + ".part").Length != size)
            {
                try { File.Delete(setup + ".part"); } catch { }
                Log("Téléchargement corrompu (SHA-256 " + got + " au lieu de " + want + "), mise à jour annulée");
                return 1;
            }
            File.Move(setup + ".part", setup);
            Log("Téléchargé et vérifié (SHA-256 OK, " + (size >> 20) + " Mo)");

            if (sim)
            {
                Log("Simulation : installation non lancée (" + setup + ")");
                try { File.Delete(setup); } catch { }
                return 0;
            }

            // 3. installation sans fenêtre (le nouvel installateur met aussi à jour HaloMaj.exe)
            int code = Run(setup, "--silencieux");
            try { File.Delete(setup); } catch { }
            Log(InstallOk(code) ? "Halo " + latest + " installée (code " + code + (code == 30 ? " : appliquée à la fermeture de Halo" : "") + ")"
                                       : "Échec de l'installation de Halo " + latest + " (code " + code + ")");
            return InstallOk(code) ? 10 : code;   // 10 : installée, redémarrer Halo pour l'avoir
        }
    }
}
