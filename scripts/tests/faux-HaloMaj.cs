// Faux programme de mise à jour pour 08-tester.ps1 : note ses arguments, attend 2 s, répond « installée » (10).
// Il remplace <dossier parent de chrome.exe>\HaloMaj.exe le temps du test : rien n'est téléchargé ni installé.
using System; using System.IO; using System.Threading;
static class FauxMaj {
    static int Main(string[] args) {
        string dir = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
        File.WriteAllText(Path.Combine(dir, "HaloMaj-test.txt"), string.Join(" ", args));
        Thread.Sleep(2000);
        return 10;
    }
}
