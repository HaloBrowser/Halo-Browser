// Halo V4 - mise à jour automatique (compilé avec HaloSetup.cs dans Halo-setup.exe)
//
// L'installateur se copie (sans Halo embarqué, ~100 Ko) dans %LOCALAPPDATA%\Halo\HaloMaj.exe et crée
// une tâche Windows « Halo - mise a jour » (toutes les 4 h, pour l'utilisateur seul, sans droits admin).
//
//   HaloMaj.exe --maj               regarde la dernière Release GitHub ; si elle est plus récente que le
//                                   Halo installé : télécharge Halo-setup.exe, vérifie son empreinte SHA-256
//                                   (donnée par GitHub), puis l'installe sans fenêtre.
//   HaloMaj.exe --maj --simulation  pareil, mais s'arrête avant d'installer
//     (tests : --telechargement=<dossier> --journal=<fichier>, pour ne rien écrire sur C:)
//   Codes de sortie (lus par le bouton « Mettre à jour » de Halo) : 0 à jour, 10 installée (redémarrer
//   Halo), 11 une vérification tourne déjà, 1 erreur (hors ligne, GitHub…), autre : échec de l'installation.
//   HaloMaj.exe --desactiver        supprime la tâche (plus de mise à jour automatique)
//   Halo-setup.exe --silencieux     installe Halo sans fenêtre (utilisé par --maj)
//
// Si Halo est ouvert pendant la mise à jour, Chromium la prépare à côté (new_chrome.exe) et l'applique
// quand Halo est fermé ; le menu de Halo propose alors « Relancer pour mettre à jour ».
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
    public static class Maj
    {
        const string Api = "https://api.github.com/repos/HaloBrowser/Halo-Browser/releases/latest";
        const string DownloadPrefix = "https://github.com/HaloBrowser/Halo-Browser/releases/download/";
        const string Asset = "Halo-setup.exe";
        public const string TaskName = "Halo - mise a jour";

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

        // ---------------------------------------------------------------- tâche Windows
        // Appelé par l'installateur (fenêtre ou silencieux) une fois Halo installé.
        public static void InstallUpdater(string self, long uiLength)
        {
            try
            {
                Directory.CreateDirectory(HaloDir);
                // 1. copie du programme (partie « interface » seulement, sans Halo embarqué)
                if (!string.Equals(Path.GetFullPath(self), Path.GetFullPath(UpdaterExe), StringComparison.OrdinalIgnoreCase))
                {
                    string tmp = UpdaterExe + ".new";
                    using (var i = new FileStream(self, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    using (var o = new FileStream(tmp, FileMode.Create, FileAccess.Write))
                    {
                        var buf = new byte[1 << 16];
                        long left = uiLength;
                        while (left > 0)
                        {
                            int n = i.Read(buf, 0, (int)Math.Min(buf.Length, left));
                            if (n <= 0) throw new IOException("lecture incomplète");
                            o.Write(buf, 0, n);
                            left -= n;
                        }
                    }
                    // HaloMaj.exe peut être en cours d'exécution (c'est lui qui a lancé la mise à jour) :
                    // Windows permet de renommer un programme ouvert, pas de l'écraser.
                    string old = UpdaterExe + ".old";
                    try { if (File.Exists(old)) File.Delete(old); } catch { }
                    if (File.Exists(UpdaterExe)) File.Move(UpdaterExe, old);
                    File.Move(tmp, UpdaterExe);
                    try { File.Delete(old); } catch { }
                }
                // 2. tâche planifiée : toutes les 4 h, rattrapée au démarrage si le PC était éteint
                string xml = TaskXml(UpdaterExe);
                string xmlFile = Path.Combine(Path.GetTempPath(), "halo-maj-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".xml");
                File.WriteAllText(xmlFile, xml, Encoding.Unicode);
                int code = Run("schtasks.exe", "/Create /F /TN \"" + TaskName + "\" /XML \"" + xmlFile + "\"");
                try { File.Delete(xmlFile); } catch { }
                Log(code == 0 ? "Mise à jour automatique activée (tâche « " + TaskName + " »)" : "Création de la tâche impossible (code " + code + ")");
            }
            catch (Exception e) { Log("Installation de la mise à jour automatique impossible : " + e.Message); }
        }

        static string Esc(string s) { return System.Security.SecurityElement.Escape(s); }

        public static string TaskXml(string exe)
        {
            return "<?xml version=\"1.0\" encoding=\"UTF-16\"?>\r\n" +
"<Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">\r\n" +
"  <RegistrationInfo><Description>Installe automatiquement les nouvelles versions de Halo publiées sur GitHub (HaloBrowser/Halo-Browser).</Description></RegistrationInfo>\r\n" +
"  <Triggers>\r\n" +
"    <CalendarTrigger>\r\n" +
"      <Repetition><Interval>PT4H</Interval><Duration>P1D</Duration><StopAtDurationEnd>false</StopAtDurationEnd></Repetition>\r\n" +
"      <StartBoundary>2026-01-01T09:00:00</StartBoundary>\r\n" +
"      <Enabled>true</Enabled>\r\n" +
"      <ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>\r\n" +
"    </CalendarTrigger>\r\n" +
"  </Triggers>\r\n" +
"  <Principals><Principal id=\"Author\"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>\r\n" +
"  <Settings>\r\n" +
"    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>\r\n" +
"    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>\r\n" +
"    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>\r\n" +
"    <StartWhenAvailable>true</StartWhenAvailable>\r\n" +
"    <RunOnlyIfNetworkAvailable>true</RunOnlyIfNetworkAvailable>\r\n" +
"    <IdleSettings><StopOnIdleEnd>false</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>\r\n" +
"    <Enabled>true</Enabled>\r\n" +
"    <Hidden>false</Hidden>\r\n" +
"    <ExecutionTimeLimit>PT2H</ExecutionTimeLimit>\r\n" +
"    <Priority>7</Priority>\r\n" +
"  </Settings>\r\n" +
"  <Actions Context=\"Author\"><Exec><Command>" + Esc(exe) + "</Command><Arguments>--maj</Arguments></Exec></Actions>\r\n" +
"</Task>\r\n";
        }

        static int Run(string exe, string arguments)
        {
            var psi = new ProcessStartInfo(exe, arguments) { UseShellExecute = false, CreateNoWindow = true };
            using (var p = Process.Start(psi)) { p.WaitForExit(); return p.ExitCode; }
        }

        // ---------------------------------------------------------------- --maj
        public static int Run(string[] args)
        {
            if (Has(args, "--desactiver"))
            {
                int c = Run("schtasks.exe", "/Delete /F /TN \"" + TaskName + "\"");
                Log("Mise à jour automatique désactivée (code " + c + ")");
                return c;
            }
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
            string self = Process.GetCurrentProcess().MainModule.FileName;
            try { File.Delete(UpdaterExe + ".old"); } catch { }

            // Halo désinstallé : on retire la tâche et on s'efface
            if (!File.Exists(ChromeExe) && !sim)
            {
                Run("schtasks.exe", "/Delete /F /TN \"" + TaskName + "\"");
                if (string.Equals(self, UpdaterExe, StringComparison.OrdinalIgnoreCase))
                    Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & del /f /q \"" + UpdaterExe + "\" \"" + LogFile + "\"") { UseShellExecute = false, CreateNoWindow = true });
                return 0;
            }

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
            Log(Setup.InstallOk(code) ? "Halo " + latest + " installée (code " + code + (code == 30 ? " : appliquée à la fermeture de Halo" : "") + ")"
                                       : "Échec de l'installation de Halo " + latest + " (code " + code + ")");
            return Setup.InstallOk(code) ? 10 : code;   // 10 : installée, redémarrer Halo pour l'avoir
        }
    }
}
