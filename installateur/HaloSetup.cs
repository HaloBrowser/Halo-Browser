// Halo V4 - interface de l'installateur (Halo-setup.exe)
// Fenêtre au style Halo autour de l'installateur Chromium (mini_installer.exe), embarqué à la fin
// de ce programme par scripts\06-interface-setup.ps1. Compilé avec le csc de .NET Framework (C# 5).
//
// Aperçu des écrans sans rien installer : Halo-setup.exe --apercu=bienvenue|installation|fin|erreur  [--en]
// Sans fenêtre : --silencieux (installe ; utilisé par HaloMaj.exe, voir HaloMaj.cs)

using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HaloSetup
{
    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            if (Array.IndexOf(args, "--silencieux") >= 0) return Setup.Silent();
            if (Array.IndexOf(args, "--en") >= 0) Setup.FR = false;
            if (Array.IndexOf(args, "--fr") >= 0) Setup.FR = true;
            var app = new Application();
            var ctl = new Setup(args);
            return app.Run(ctl.Window);
        }
    }

    public class Setup
    {
        const string Version = "@@VERSION@@";
        const string Magic = "HALOPAY1";
        // Réglages par défaut de Halo (config\initial_preferences), copiés par l'installateur à côté de chrome.exe
        const string Prefs = @"@@PREFS@@";

        public Window Window;
        readonly string[] args;
        readonly string self;
        readonly string chromeExe;
        bool installing;
        double shown, target;
        DateTime runStart;
        bool running;
        DispatcherTimer timer;

        public Setup(string[] args)
        {
            this.args = args;
            self = Process.GetCurrentProcess().MainModule.FileName;
            chromeExe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                     @"Halo\Application\chrome.exe");
            Window = (Window)XamlReader.Parse(Traduire(Xaml));
            Wire();
        }

        T F<T>(string name) where T : class { return Window.FindName(name) as T; }

        // Langue : français si Windows est en français, anglais sinon
        // (--en / --fr : forcer la langue, pour les aperçus)
        internal static bool FR = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr";
        static string L(string fr, string en) { return FR ? fr : en; }
        static readonly string[] XamlEn = {
            "Title='Installation de Halo'", "Title='Halo Setup'",
            "Text='Bienvenue dans'", "Text='Welcome to'",
            "Text='Le navigateur rapide qui bloque les pubs et les traqueurs, basé sur Chromium.'", "Text='The fast browser that blocks ads and trackers, built on Chromium.'",
            "Text='Bouclier intégré : pubs, traqueurs et pubs YouTube'", "Text='Built-in shield: ads, trackers and YouTube ads'",
            "Text='Traqueurs de Chrome désactivés'", "Text='Chrome&apos;s tracking turned off'",
            "Text='Vos sites et vos comptes Google marchent comme sur Chrome'", "Text='Your sites and Google accounts work just like in Chrome'",
            "Content='Créer un raccourci sur le Bureau'", "Content='Create a desktop shortcut'",
            "Content='Installer Halo'", "Content='Install Halo'",
            "Text='Installation de Halo'", "Text='Installing Halo'",
            "Text='Préparation des fichiers…'", "Text='Preparing files…'",
            "Text='Ça ne prend qu&apos;un instant.'", "Text='This only takes a moment.'",
            "Text='Halo est prêt'", "Text='Halo is ready'",
            "Text='Halo est installé. Retrouvez-le dans le menu Démarrer. Il se mettra à jour tout seul. Bonne navigation, sans pubs ni traqueurs.'",
            "Text='Halo is installed. You&apos;ll find it in the Start menu, and it updates itself. Enjoy browsing without ads or trackers.'",
            "Content='Lancer Halo'", "Content='Launch Halo'",
            "Content='Fermer'", "Content='Close'",
            "Text='L&apos;installation n&apos;a pas abouti'", "Text='Setup didn&apos;t finish'",
            "Content='Réessayer'", "Content='Try again'"
        };
        static string Traduire(string xaml)
        {
            if (FR) return xaml;
            for (int i = 0; i < XamlEn.Length; i += 2)
            {
                if (xaml.IndexOf(XamlEn[i], StringComparison.Ordinal) < 0) throw new Exception("Texte introuvable : " + XamlEn[i]);
                xaml = xaml.Replace(XamlEn[i], XamlEn[i + 1]);
            }
            return xaml;
        }

        void Wire()
        {
            try
            {
                var ico = System.Drawing.Icon.ExtractAssociatedIcon(self);
                Window.Icon = Imaging.CreateBitmapSourceFromHIcon(ico.Handle, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
            }
            catch { }

            Window.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e) { if (e.ButtonState == MouseButtonState.Pressed) Window.DragMove(); };
            Window.Closing += delegate(object s, System.ComponentModel.CancelEventArgs e) { if (installing) e.Cancel = true; };
            F<Button>("BtnMin").Click += delegate { Window.WindowState = WindowState.Minimized; };
            F<Button>("BtnClose").Click += delegate { Window.Close(); };
            F<Button>("BtnInstall").Click += delegate { StartInstall(); };
            F<Button>("BtnLaunch").Click += delegate { Launch(); };
            F<Button>("BtnDone").Click += delegate { Window.Close(); };
            F<Button>("BtnRetry").Click += delegate { StartInstall(); };
            F<Button>("BtnQuit").Click += delegate { Window.Close(); };

            F<TextBlock>("TxtVersion").Text = "Version " + Version;
            bool update = File.Exists(chromeExe);
            F<Button>("BtnInstall").Content = update ? L("Mettre à jour Halo", "Update Halo") : L("Installer Halo", "Install Halo");
            F<TextBlock>("TxtWhere").Text = update
                ? L("Halo est déjà installé : il sera mis à jour. Vos favoris, mots de passe et réglages sont conservés.",
                    "Halo is already installed: it will be updated. Your bookmarks, passwords and settings are kept.")
                : L("Installé pour vous seul, sans droits d'administrateur, dans %LOCALAPPDATA%\\Halo  ·  environ 600 Mo",
                    "Installed just for you, no admin rights needed, in %LOCALAPPDATA%\\Halo  ·  about 600 MB");

            timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(30) };
            timer.Tick += delegate { Tick(); };

            foreach (var a in args)
            {
                if (!a.StartsWith("--apercu=")) continue;
                var page = a.Substring(9);
                if (page == "installation") { Show("PageInstall"); Spin(true); target = shown = 62; F<TextBlock>("TxtStatus").Text = L("Installation du bouclier et des réglages…", "Installing the shield and settings…"); Window.Loaded += delegate { Draw(); }; }
                else if (page == "fin") Show("PageDone");
                else if (page == "erreur") { Show("PageError"); F<TextBlock>("TxtError").Text = L("Code d'erreur : 12. Réessayez, ou redémarrez l'ordinateur puis relancez l'installation.", "Error code: 12. Try again, or restart your computer and run setup again."); }
                F<Button>("BtnInstall").IsEnabled = false;
            }
        }

        void Show(string page)
        {
            foreach (var p in new[] { "PageWelcome", "PageInstall", "PageDone", "PageError" })
            {
                var el = F<FrameworkElement>(p);
                if (p != page) { el.Visibility = Visibility.Collapsed; continue; }
                el.Visibility = Visibility.Visible;
                el.Opacity = 0;
                var tt = new TranslateTransform(0, 14);
                el.RenderTransform = tt;
                var d = new Duration(TimeSpan.FromMilliseconds(380));
                var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
                el.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(0, 1, d) { EasingFunction = ease });
                tt.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(14, 0, d) { EasingFunction = ease });
            }
        }

        void Spin(bool on)
        {
            var sp = F<FrameworkElement>("Spinner");
            var rot = F<RotateTransform>("SpinRot");
            sp.Visibility = on ? Visibility.Visible : Visibility.Collapsed;
            if (on) rot.BeginAnimation(RotateTransform.AngleProperty, new DoubleAnimation(0, 360, TimeSpan.FromSeconds(1.3)) { RepeatBehavior = RepeatBehavior.Forever });
            else rot.BeginAnimation(RotateTransform.AngleProperty, null);
        }

        void Draw()
        {
            var track = F<FrameworkElement>("Track");
            F<FrameworkElement>("Bar").Width = Math.Max(8, track.ActualWidth * shown / 100.0);
            F<TextBlock>("TxtPct").Text = ((int)Math.Round(shown)) + " %";
        }

        void Tick()
        {
            if (running)
            {
                double t = (DateTime.Now - runStart).TotalSeconds;
                target = Math.Max(target, 25 + 70 * (1 - Math.Exp(-t / 18.0)));
                F<TextBlock>("TxtStatus").Text = t < 4 ? L("Copie de Halo…", "Copying Halo…") : t < 12 ? L("Installation du bouclier et des réglages…", "Installing the shield and settings…") : L("Finalisation…", "Finishing…");
            }
            shown += (target - shown) * 0.12;
            Draw();
        }

        bool HaloRunning()
        {
            string dir = Path.GetDirectoryName(chromeExe);
            foreach (var p in Process.GetProcessesByName("chrome"))
            {
                try { if (p.MainModule.FileName.StartsWith(dir, StringComparison.OrdinalIgnoreCase)) return true; }
                catch { }
            }
            return false;
        }

        void StartInstall()
        {
            if (HaloRunning())
            {
                F<TextBlock>("TxtError").Text = L("Halo est ouvert. Fermez toutes ses fenêtres, puis cliquez sur Réessayer.", "Halo is open. Close all its windows, then click Try again.");
                Show("PageError");
                return;
            }
            installing = true;
            F<UIElement>("BtnClose").Visibility = Visibility.Hidden;
            Show("PageInstall");
            Spin(true);
            shown = target = 0;
            running = false;
            F<TextBlock>("TxtStatus").Text = L("Préparation des fichiers…", "Preparing files…");
            timer.Start();
            bool desktop = F<CheckBox>("ChkDesktop").IsChecked == true;
            var th = new Thread(delegate() { Work(desktop); });
            th.IsBackground = true;
            th.Start();
        }

        void Ui(Action a) { Window.Dispatcher.BeginInvoke(a); }

        // Codes de fin de l'installateur Chromium qui veulent dire « c'est installé »
        // (30 = Halo était ouvert : la nouvelle version s'appliquera à sa fermeture)
        public static bool InstallOk(int code) { return Maj.InstallOk(code); }

        static string SelfPath() { return Process.GetCurrentProcess().MainModule.FileName; }

        // Sort l'installateur Chromium embarqué à la fin de ce programme, l'exécute, puis installe la
        // mise à jour automatique. Renvoie null si tout va bien, sinon le message d'erreur.
        static string InstallFromPayload(Action<double> progress, Action started, out int code)
        {
            string self = SelfPath();
            string dir = Path.Combine(Path.GetTempPath(), "HaloSetup-" + Guid.NewGuid().ToString("N").Substring(0, 8));
            string exe = Path.Combine(dir, "mini_installer.exe");
            code = -1;
            string error = null;
            try
            {
                Directory.CreateDirectory(dir);
                // 1. sortir l'installateur Chromium embarqué à la fin de ce programme
                using (var fs = new FileStream(self, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    fs.Seek(-16, SeekOrigin.End);
                    var br = new BinaryReader(fs);
                    long len = br.ReadInt64();
                    if (Encoding.ASCII.GetString(br.ReadBytes(8)) != Magic || len <= 0 || len > fs.Length)
                        throw new Exception(L("Ce fichier d'installation est incomplet. Téléchargez-le à nouveau.", "This setup file is incomplete. Please download it again."));
                    fs.Seek(-16 - len, SeekOrigin.End);
                    using (var outf = new FileStream(exe, FileMode.Create, FileAccess.Write))
                    {
                        var buf = new byte[1 << 20];
                        long done = 0;
                        while (done < len)
                        {
                            int n = fs.Read(buf, 0, (int)Math.Min(buf.Length, len - done));
                            if (n <= 0) throw new Exception(L("Lecture du fichier d'installation impossible.", "Can't read the setup file."));
                            outf.Write(buf, 0, n);
                            done += n;
                            progress(25.0 * done / len);
                        }
                    }
                }
                // 2. lancer l'installation (sans ouvrir Halo : le bouton "Lancer Halo" s'en charge)
                started();
                string prefs = Path.Combine(dir, "initial_preferences");
                File.WriteAllText(prefs, Prefs, new UTF8Encoding(false));
                var psi = new ProcessStartInfo(exe, "--do-not-launch-chrome --installerdata=\"" + prefs + "\"") { UseShellExecute = false, CreateNoWindow = true };
                using (var p = Process.Start(psi))
                {
                    p.WaitForExit();
                    code = p.ExitCode;
                }
                if (!(InstallOk(code) && File.Exists(Maj.ChromeExe)))
                {
                    error = code == 4
                        ? L("Une version plus récente de Halo est déjà installée.", "A newer version of Halo is already installed.")
                        : L("Code d'erreur : ", "Error code: ") + code + L(". Fermez Halo s'il est ouvert, puis réessayez.", ". Close Halo if it's open, then try again.");
                }
            }
            catch (Exception e) { error = e.Message; }
            finally
            {
                try { Directory.Delete(dir, true); } catch { }
            }
            // 3. programme de mise à jour (HaloMaj.exe), lancé par Halo quand il est ouvert
            if (error == null) Maj.InstallUpdater();
            return error;
        }

        // Halo-setup.exe --silencieux : installation sans fenêtre (mise à jour automatique)
        public static int Silent()
        {
            int code;
            string error = InstallFromPayload(delegate(double d) { }, delegate { }, out code);
            Maj.Log(error == null ? "Installation silencieuse de Halo " + Version + " : OK (code " + code + ")"
                                  : "Installation silencieuse de Halo " + Version + " : " + error);
            return error == null ? 0 : (code > 0 ? code : 1);
        }

        void Work(bool desktop)
        {
            int code;
            string error = InstallFromPayload(
                delegate(double pr) { Ui(delegate { target = pr; }); },
                delegate { Ui(delegate { runStart = DateTime.Now; running = true; }); },
                out code);
            if (error == null && !desktop)
            {
                string lnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Halo.lnk");
                try { if (File.Exists(lnk)) File.Delete(lnk); } catch { }
            }
            string err = error;
            Ui(delegate { Finish(err); });
        }

        void Finish(string error)
        {
            running = false;
            if (error == null)
            {
                target = 100;
                F<TextBlock>("TxtStatus").Text = L("Terminé", "Done");
                var t = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
                t.Tick += delegate { t.Stop(); timer.Stop(); installing = false; Spin(false); F<UIElement>("BtnClose").Visibility = Visibility.Visible; Show("PageDone"); };
                t.Start();
            }
            else
            {
                timer.Stop();
                installing = false;
                Spin(false);
                F<UIElement>("BtnClose").Visibility = Visibility.Visible;
                F<TextBlock>("TxtError").Text = error;
                Show("PageError");
            }
        }

        void Launch()
        {
            try { Process.Start(new ProcessStartInfo(chromeExe) { UseShellExecute = true }); } catch { }
            Window.Close();
        }

        const string Xaml = @"
<Window xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation'
        xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'
        Title='Installation de Halo' Width='800' Height='500' WindowStyle='None' AllowsTransparency='True'
        Background='Transparent' ResizeMode='CanMinimize' WindowStartupLocation='CenterScreen'
        FontFamily='Segoe UI Variable Text, Segoe UI' UseLayoutRounding='True'>
  <Window.Resources>
    <LinearGradientBrush x:Key='Accent' StartPoint='0,0' EndPoint='1,1'>
      <GradientStop Color='#7C5CFF' Offset='0'/><GradientStop Color='#00E5FF' Offset='1'/>
    </LinearGradientBrush>
    <LinearGradientBrush x:Key='Title' StartPoint='0,0' EndPoint='1,0'>
      <GradientStop Color='#FFFFFF' Offset='0.25'/><GradientStop Color='#00E5FF' Offset='1'/>
    </LinearGradientBrush>
    <Style x:Key='Primary' TargetType='Button'>
      <Setter Property='Foreground' Value='White'/>
      <Setter Property='FontSize' Value='15'/>
      <Setter Property='FontWeight' Value='SemiBold'/>
      <Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Height' Value='48'/>
      <Setter Property='Padding' Value='36,0'/>
      <Setter Property='Template'>
        <Setter.Value>
          <ControlTemplate TargetType='Button'>
            <Border x:Name='b' CornerRadius='24' Background='{StaticResource Accent}' Padding='{TemplateBinding Padding}'>
              <Border.Effect><DropShadowEffect Color='#7C5CFF' BlurRadius='26' ShadowDepth='0' Opacity='0.55'/></Border.Effect>
              <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property='IsMouseOver' Value='True'>
                <Setter TargetName='b' Property='Effect'>
                  <Setter.Value><DropShadowEffect Color='#00E5FF' BlurRadius='34' ShadowDepth='0' Opacity='0.85'/></Setter.Value>
                </Setter>
              </Trigger>
              <Trigger Property='IsPressed' Value='True'><Setter TargetName='b' Property='Opacity' Value='0.85'/></Trigger>
              <Trigger Property='IsEnabled' Value='False'><Setter TargetName='b' Property='Opacity' Value='0.9'/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key='Secondary' TargetType='Button'>
      <Setter Property='Foreground' Value='#E8E5FF'/>
      <Setter Property='FontSize' Value='15'/>
      <Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Height' Value='48'/>
      <Setter Property='Padding' Value='30,0'/>
      <Setter Property='Template'>
        <Setter.Value>
          <ControlTemplate TargetType='Button'>
            <Border x:Name='b' CornerRadius='24' Background='#14FFFFFF' BorderBrush='#3A2F6B' BorderThickness='1' Padding='{TemplateBinding Padding}'>
              <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property='IsMouseOver' Value='True'>
                <Setter TargetName='b' Property='Background' Value='#26FFFFFF'/>
                <Setter TargetName='b' Property='BorderBrush' Value='#00E5FF'/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key='Chrome' TargetType='Button'>
      <Setter Property='Foreground' Value='#A99FD6'/>
      <Setter Property='FontFamily' Value='Segoe MDL2 Assets'/>
      <Setter Property='FontSize' Value='11'/>
      <Setter Property='Width' Value='38'/>
      <Setter Property='Height' Value='32'/>
      <Setter Property='Template'>
        <Setter.Value>
          <ControlTemplate TargetType='Button'>
            <Border x:Name='b' CornerRadius='8' Background='Transparent'>
              <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property='IsMouseOver' Value='True'>
                <Setter TargetName='b' Property='Background' Value='#22FFFFFF'/>
                <Setter Property='Foreground' Value='White'/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key='Toggle' TargetType='CheckBox'>
      <Setter Property='Foreground' Value='#E8E5FF'/>
      <Setter Property='FontSize' Value='13.5'/>
      <Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Template'>
        <Setter.Value>
          <ControlTemplate TargetType='CheckBox'>
            <StackPanel Orientation='Horizontal' Background='Transparent'>
              <Grid Width='42' Height='24' VerticalAlignment='Center'>
                <Border x:Name='track' CornerRadius='12' Background='#2A2155' BorderBrush='#3A2F6B' BorderThickness='1'/>
                <Ellipse x:Name='thumb' Width='16' Height='16' Fill='#C9C2F0' HorizontalAlignment='Left' Margin='4,0,0,0'/>
              </Grid>
              <ContentPresenter VerticalAlignment='Center' Margin='12,0,0,0'/>
            </StackPanel>
            <ControlTemplate.Triggers>
              <Trigger Property='IsChecked' Value='True'>
                <Setter TargetName='track' Property='Background' Value='{StaticResource Accent}'/>
                <Setter TargetName='track' Property='BorderThickness' Value='0'/>
                <Setter TargetName='thumb' Property='HorizontalAlignment' Value='Right'/>
                <Setter TargetName='thumb' Property='Margin' Value='0,0,4,0'/>
                <Setter TargetName='thumb' Property='Fill' Value='White'/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key='Feature' TargetType='TextBlock'>
      <Setter Property='Foreground' Value='#E8E5FF'/>
      <Setter Property='FontSize' Value='13.5'/>
      <Setter Property='VerticalAlignment' Value='Center'/>
    </Style>
  </Window.Resources>

  <Grid>
    <Grid.Clip><RectangleGeometry Rect='0,0,800,500' RadiusX='22' RadiusY='22'/></Grid.Clip>
    <Border Background='#0D0B1E' CornerRadius='22'/>
    <Ellipse Width='560' Height='560' Margin='-230,-250,0,0' HorizontalAlignment='Left' VerticalAlignment='Top' IsHitTestVisible='False'>
      <Ellipse.Fill><RadialGradientBrush><GradientStop Color='#667C5CFF' Offset='0'/><GradientStop Color='#007C5CFF' Offset='1'/></RadialGradientBrush></Ellipse.Fill>
    </Ellipse>
    <Ellipse Width='620' Height='620' Margin='0,0,-260,-300' HorizontalAlignment='Right' VerticalAlignment='Bottom' IsHitTestVisible='False'>
      <Ellipse.Fill><RadialGradientBrush><GradientStop Color='#4400E5FF' Offset='0'/><GradientStop Color='#0000E5FF' Offset='1'/></RadialGradientBrush></Ellipse.Fill>
    </Ellipse>
    <Border CornerRadius='22' BorderBrush='#2A2155' BorderThickness='1' IsHitTestVisible='False'/>

    <Grid>
      <Grid.ColumnDefinitions><ColumnDefinition Width='310'/><ColumnDefinition/></Grid.ColumnDefinitions>

      <Grid Grid.Column='0'>
        <Viewbox Width='168' Height='168' VerticalAlignment='Center' HorizontalAlignment='Center' Margin='0,0,0,20'>
          <Viewbox.Effect><DropShadowEffect Color='#7C5CFF' BlurRadius='48' ShadowDepth='0' Opacity='0.8'/></Viewbox.Effect>
          <Canvas Width='100' Height='100'>
            <Ellipse Width='86' Height='86' Canvas.Left='7' Canvas.Top='7' StrokeThickness='6' Stroke='{StaticResource Accent}'/>
            <Ellipse Width='56' Height='56' Canvas.Left='22' Canvas.Top='22' StrokeThickness='6' Stroke='{StaticResource Accent}' Opacity='0.85'/>
            <Ellipse Width='28' Height='28' Canvas.Left='36' Canvas.Top='36' Fill='{StaticResource Accent}'/>
            <Ellipse x:Name='Spinner' Width='100' Height='100' Canvas.Left='0' Canvas.Top='0' StrokeThickness='2.2' Stroke='#00E5FF'
                     StrokeDashArray='14 60' StrokeDashCap='Round' Visibility='Collapsed' RenderTransformOrigin='0.5,0.5'>
              <Ellipse.RenderTransform><RotateTransform x:Name='SpinRot'/></Ellipse.RenderTransform>
            </Ellipse>
          </Canvas>
        </Viewbox>
        <TextBlock x:Name='TxtVersion' Foreground='#6F6799' FontSize='11.5' HorizontalAlignment='Center' VerticalAlignment='Bottom' Margin='0,0,0,26'/>
      </Grid>

      <Grid Grid.Column='1' Margin='6,0,52,0'>
        <StackPanel x:Name='PageWelcome' VerticalAlignment='Center'>
          <TextBlock Text='Bienvenue dans' Foreground='#A99FD6' FontSize='15'/>
          <TextBlock Text='Halo' FontSize='58' FontWeight='Light' FontFamily='Segoe UI Variable Display, Segoe UI' Margin='0,-6,0,4' Foreground='{StaticResource Title}'/>
          <TextBlock TextWrapping='Wrap' Foreground='#CFCAF0' FontSize='15' LineHeight='22'
                     Text='Le navigateur rapide qui bloque les pubs et les traqueurs, basé sur Chromium.'/>
          <StackPanel Margin='0,22,0,0'>
            <StackPanel Orientation='Horizontal' Margin='0,0,0,10'>
              <Ellipse Width='7' Height='7' Fill='{StaticResource Accent}' Margin='2,0,14,0'/>
              <TextBlock Style='{StaticResource Feature}' Text='Bouclier intégré : pubs, traqueurs et pubs YouTube'/>
            </StackPanel>
            <StackPanel Orientation='Horizontal' Margin='0,0,0,10'>
              <Ellipse Width='7' Height='7' Fill='{StaticResource Accent}' Margin='2,0,14,0'/>
              <TextBlock Style='{StaticResource Feature}' Text='Traqueurs de Chrome désactivés'/>
            </StackPanel>
            <StackPanel Orientation='Horizontal'>
              <Ellipse Width='7' Height='7' Fill='{StaticResource Accent}' Margin='2,0,14,0'/>
              <TextBlock Style='{StaticResource Feature}' Text='Vos sites et vos comptes Google marchent comme sur Chrome'/>
            </StackPanel>
          </StackPanel>
          <CheckBox x:Name='ChkDesktop' IsChecked='True' Style='{StaticResource Toggle}' Content='Créer un raccourci sur le Bureau' Margin='0,26,0,0' HorizontalAlignment='Left'/>
          <Button x:Name='BtnInstall' Style='{StaticResource Primary}' Content='Installer Halo' Margin='0,26,0,0' HorizontalAlignment='Left'/>
          <TextBlock x:Name='TxtWhere' Margin='0,16,0,0' FontSize='11.5' Foreground='#7E76A8' TextWrapping='Wrap'/>
        </StackPanel>

        <StackPanel x:Name='PageInstall' VerticalAlignment='Center' Visibility='Collapsed'>
          <TextBlock Text='Installation de Halo' Foreground='White' FontSize='30' FontWeight='Light' FontFamily='Segoe UI Variable Display, Segoe UI'/>
          <TextBlock x:Name='TxtStatus' Text='Préparation des fichiers…' Foreground='#A99FD6' FontSize='14' Margin='0,8,0,30'/>
          <Grid x:Name='Track' Height='8'>
            <Border CornerRadius='4' Background='#221B45'/>
            <Border x:Name='Bar' CornerRadius='4' Background='{StaticResource Accent}' HorizontalAlignment='Left' Width='8'>
              <Border.Effect><DropShadowEffect Color='#00E5FF' BlurRadius='16' ShadowDepth='0' Opacity='0.75'/></Border.Effect>
            </Border>
          </Grid>
          <TextBlock x:Name='TxtPct' Text='0 %' Foreground='#7E76A8' FontSize='12' Margin='0,10,0,0' HorizontalAlignment='Right'/>
          <TextBlock Text='Ça ne prend qu&apos;un instant.' Foreground='#6F6799' FontSize='12' Margin='0,26,0,0'/>
        </StackPanel>

        <StackPanel x:Name='PageDone' VerticalAlignment='Center' Visibility='Collapsed'>
          <TextBlock Text='Halo est prêt' FontSize='46' FontWeight='Light' FontFamily='Segoe UI Variable Display, Segoe UI' Foreground='{StaticResource Title}'/>
          <TextBlock TextWrapping='Wrap' Foreground='#CFCAF0' FontSize='15' LineHeight='22' Margin='0,10,0,0'
                     Text='Halo est installé. Retrouvez-le dans le menu Démarrer. Il se mettra à jour tout seul. Bonne navigation, sans pubs ni traqueurs.'/>
          <StackPanel Orientation='Horizontal' Margin='0,34,0,0'>
            <Button x:Name='BtnLaunch' Style='{StaticResource Primary}' Content='Lancer Halo'/>
            <Button x:Name='BtnDone' Style='{StaticResource Secondary}' Content='Fermer' Margin='12,0,0,0'/>
          </StackPanel>
        </StackPanel>

        <StackPanel x:Name='PageError' VerticalAlignment='Center' Visibility='Collapsed'>
          <TextBlock Text='L&apos;installation n&apos;a pas abouti' Foreground='White' FontSize='30' FontWeight='Light' FontFamily='Segoe UI Variable Display, Segoe UI'/>
          <TextBlock x:Name='TxtError' TextWrapping='Wrap' Foreground='#FF9A8B' FontSize='14' LineHeight='21' Margin='0,12,0,0'/>
          <StackPanel Orientation='Horizontal' Margin='0,32,0,0'>
            <Button x:Name='BtnRetry' Style='{StaticResource Primary}' Content='Réessayer'/>
            <Button x:Name='BtnQuit' Style='{StaticResource Secondary}' Content='Fermer' Margin='12,0,0,0'/>
          </StackPanel>
        </StackPanel>
      </Grid>
    </Grid>

    <StackPanel Orientation='Horizontal' HorizontalAlignment='Right' VerticalAlignment='Top' Margin='0,12,14,0'>
      <Button x:Name='BtnMin' Style='{StaticResource Chrome}' Content='&#xE921;'/>
      <Button x:Name='BtnClose' Style='{StaticResource Chrome}' Content='&#xE8BB;'/>
    </StackPanel>
  </Grid>
</Window>";
    }
}
