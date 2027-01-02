// The wizard runs as the current user. Windows Installer and the official
// PawnIO setup own their individual elevation prompts and cancellation flows.
using Microsoft.Win32;
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;

sealed class Setup
{
    const string Msi = "Luma.msi", Pawn = "PawnIO_setup.exe";
    const string RunKey = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run";
    const string CpuKey = @"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0";
    static readonly string Target = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Luma");
    static readonly string AppPath = Path.Combine(Target, "Luma.exe");
    enum Support { Missing, Present, OtherCpu, Unknown }
    readonly Window view;
    readonly CheckBox driver, desktop, login;
    readonly Button action, back, lang, quit;
    readonly TextBlock status;
    readonly Support support;
    bool english, busy, finished;

    static Support Detect()
    {
        try
        {
            var vendor = Registry.GetValue(CpuKey, "VendorIdentifier", null) as string;
            if (String.IsNullOrEmpty(vendor)) return Support.Unknown;
            if (vendor != "GenuineIntel") return Support.OtherCpu;
            using (var service = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\PawnIO"))
                return service == null ? Support.Missing : Support.Present;
        }
        catch { return Support.Unknown; }
    }

    static Stream Resource(string name)
    {
        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (stream == null) throw new InvalidDataException(name);
        return stream;
    }

    static bool Matches(Stream stream, string digest)
    {
        using (var hash = SHA256.Create())
            return BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "") == digest;
    }

    // Hold a read lock from the integrity check through child process exit.
    static int Payload(bool pawn, string features, bool test)
    {
        string name = pawn ? Pawn : Msi;
        string dir = Path.Combine(Path.GetTempPath(), "Luma-" + Guid.NewGuid().ToString("N"));
        string file = Path.Combine(dir, name);
        Directory.CreateDirectory(dir);
        try
        {
            using (var source = Resource(name))
            using (var dest = new FileStream(file, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                source.CopyTo(dest);

            using (var locked = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (!Matches(locked, pawn ? Bundle.DriverHash : Bundle.MsiHash))
                    throw new InvalidDataException(name);
                if (test) return 0;
                var start = pawn
                    ? new ProcessStartInfo(file) { UseShellExecute = true, Verb = "runas" }
                    : new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "msiexec.exe"),
                        "/i \"" + file + "\" /qb /norestart " + features) { UseShellExecute = false };
                start.WorkingDirectory = dir;
                using (var child = Process.Start(start))
                {
                    child.WaitForExit();
                    return child.ExitCode;
                }
            }
        }
        finally
        {
            try { File.Delete(file); Directory.Delete(dir); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    static string Features(bool icon, bool auto)
    {
        string add = "ADDLOCAL=LumaDesktop" + (icon ? ",DesktopIcon" : "") + (auto ? ",Login" : "");
        string remove = icon ? (auto ? "" : "Login") : (auto ? "DesktopIcon" : "DesktopIcon,Login");
        return add + (remove.Length == 0 ? "" : " REMOVE=" + remove);
    }

    static bool OfferDriver(bool selected, Support initial, Support latest)
    {
        return selected && initial == Support.Missing && latest == Support.Missing;
    }

    T Find<T>(string name) where T : FrameworkElement { return (T)view.FindName(name); }
    string T(string vi, string en) { return english ? en : vi; }
    void Label(string name, string value) { Find<TextBlock>(name).Text = value; }

    Setup(Support state, bool en, bool test)
    {
        support = state;
        english = en;
        using (var input = Resource("Setup.xaml"))
            view = (Window)XamlReader.Load(input);
        var fit = Find<Viewbox>("Fit");
        fit.MaxHeight = SystemParameters.WorkArea.Height - 12;
        fit.MaxWidth = SystemParameters.WorkArea.Width - 12;
        driver = Find<CheckBox>("Driver");
        desktop = Find<CheckBox>("DesktopIcon");
        login = Find<CheckBox>("Login");
        status = Find<TextBlock>("Status");
        action = Find<Button>("Action");
        lang = Find<Button>("Lang");
        back = Find<Button>("Back");
        quit = Find<Button>("Quit");
        driver.IsChecked = state == Support.Present;
        driver.IsEnabled = state == Support.Missing;
        desktop.IsChecked = true;
        if (!test)
        {
            try
            {
                var current = Registry.GetValue(RunKey, "Luma", "") as string;
                login.IsChecked = current != null &&
                    current.IndexOf(AppPath, StringComparison.OrdinalIgnoreCase) >= 0;
                if (File.Exists(AppPath))
                    desktop.IsChecked = File.Exists(Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), "Luma.lnk"));
            }
            catch (System.Security.SecurityException) { }
        }
        Label("Target", Target);
        Label("Build", "v" + Bundle.Version + "   /   Windows x64");
        Copy();
        if (test) return; // Preview instances do not get an installation handler.
        Find<Grid>("Top").MouseLeftButtonDown += delegate { view.DragMove(); };
        view.Closing += delegate(object sender, CancelEventArgs e) { e.Cancel = busy; };
        view.PreviewKeyDown += delegate(object sender, System.Windows.Input.KeyEventArgs e) {
            if (e.Key == System.Windows.Input.Key.Escape && !busy) view.Close();
        };
        lang.Click += delegate { english = !english; Copy(); };
        back.Click += delegate { view.Close(); };
        quit.Click += delegate { view.Close(); };
        action.Click += async delegate { await Next(); };
    }

    void Copy()
    {
        lang.Content = T("English", "Tiếng Việt");
        AutomationProperties.SetName(quit, T("Đóng", "Close"));
        Label("Heading", T("Cài đặt Luma", "Install Luma"));
        Label("Subtitle", T("Tùy chọn cho máy tính này", "Choose what to install on this PC"));
        Label("About", T("Trình chỉnh LED và màn hình LCD cho mọi tài khoản.",
            "LED and LCD editor for all users."));
        Label("DriverLabel", T("Nhiệt độ CPU Intel", "Intel CPU temperature"));
        string info;
        switch (support)
        {
            case Support.Present:
                info = T("Đã có PawnIO. Luma sẽ giữ nguyên driver hiện tại.",
                    "PawnIO detected. The existing driver will be kept.");
                break;
            case Support.OtherCpu:
                info = T("CPU này chưa được hỗ trợ. Luma sẽ dùng nguồn cảm biến có sẵn.",
                    "This CPU is unsupported. Luma will use available sensor sources.");
                break;
            case Support.Unknown:
                info = T("Chưa xác định được cấu hình. Bạn có thể kiểm tra lại trong Luma.",
                    "Could not detect this configuration. Check again in Luma.");
                break;
            default:
                info = T("Cài driver PawnIO 2.2.0 có chữ ký để đọc nhiệt độ mà không cần mở ứng dụng khác. Bạn sẽ xác nhận riêng ở bước tiếp theo.",
                    "Install the signed PawnIO 2.2.0 driver to read temperatures without another app. You will confirm this in a separate step.");
                break;
        }
        Label("DriverInfo", info);
        AutomationProperties.SetName(driver, Find<TextBlock>("DriverLabel").Text + ". " + info);
        desktop.Content = T("Tạo lối tắt trên Desktop", "Create a desktop shortcut");
        login.Content = T("Chạy Luma khi đăng nhập Windows", "Launch Luma at sign-in");
        back.Content = T("Hủy", "Cancel");
        action.Content = T("Cài đặt", "Install");
        status.Text = T("Thoát Luma trước khi cài. Windows sẽ yêu cầu quyền quản trị để cài ứng dụng và dịch vụ Luma CPU chạy theo yêu cầu.",
            "Quit Luma first. Windows will ask for administrator permission to install the app and the on-demand Luma CPU service.");
    }

    void Working(bool active)
    {
        busy = active;
        var progress = Find<ProgressBar>("Progress");
        progress.IsIndeterminate = active;
        progress.Visibility = active ? Visibility.Visible : Visibility.Collapsed;
        Find<Border>("Options").IsEnabled = action.IsEnabled = back.IsEnabled = quit.IsEnabled = lang.IsEnabled = !active;
    }

    static bool Success(int code) { return code == 0 || code == 3010 || code == 1641; }

    async Task Next()
    {
        if (busy) return;
        if (finished)
        {
            try
            {
                Process.Start(new ProcessStartInfo(AppPath) { UseShellExecute = false, WorkingDirectory = Target });
                view.Close();
            }
            catch { status.Text = T("Hãy mở Luma từ menu Start.", "Open Luma from the Start menu."); }
            return;
        }
        bool restart = false;
        bool wantDriver = driver.IsChecked == true && driver.IsEnabled;
        string features = Features(desktop.IsChecked == true, login.IsChecked == true);
        Working(true);
        try
        {
            status.Text = T("Đang kiểm tra và cài đặt Luma…", "Verifying and installing Luma…");
            int code = await Task.Run(() => Payload(false, features, false));
            if (!Success(code))
            {
                status.Text = code == 1602 || code == 1223
                    ? T("Đã hủy cài đặt Luma.", "Luma installation canceled.")
                    : T("Windows Installer gặp lỗi ", "Windows Installer error ") + code +
                      T(". Thoát Luma rồi thử lại.", ". Quit Luma and try again.");
                return;
            }
            finished = true;
            restart = code != 0;
            if (!restart && OfferDriver(wantDriver, support, Detect()))
            {
                status.Text = T("Đã cài Luma. Hãy chọn bản chính thức có chữ ký trong cửa sổ PawnIO. Giữ nguyên thiết lập bảo vệ.",
                    "Luma installed. Select the signed official edition in PawnIO setup. Keep signature checks enabled.");
                int result = await Task.Run(() => Payload(true, null, false));
                restart = result == 3010 || result == 1641;
                if (!Success(result) || (!restart && Detect() != Support.Present))
                {
                    DriverSkipped();
                    return;
                }
            }
            if (wantDriver && Detect() != Support.Present && !restart)
            {
                DriverSkipped();
                return;
            }
            status.Text = restart
                ? T("Hãy khởi động lại Windows rồi mở Luma. Kiểm tra nhiệt độ CPU trong Tổng quan.",
                    "Restart Windows, then open Luma. Check CPU temperature in Overview.")
                : T("Đèn LED và màn hình LCD sẽ ở chế độ xem trước khi mở ứng dụng.",
                    "LED and LCD outputs start in preview mode.");
        }
        catch (Exception ex)
        {
            if (finished) DriverSkipped();
            else if (ex is InvalidDataException)
                status.Text = T("Gói cài đặt không nguyên vẹn. Hãy tải lại Luma.", "Package integrity check failed. Download Luma again.");
            else status.Text = T("Không thể cài đặt Luma. ", "Could not install Luma. ") + ex.Message;
        }
        finally
        {
            Working(false);
            if (finished)
            {
                Find<Border>("Options").Visibility = lang.Visibility = Visibility.Collapsed;
                Label("Heading", T("Đã cài đặt Luma", "Luma installed"));
                Label("Subtitle", T("Bạn có thể mở Luma từ menu Start.", "You can find Luma in the Start menu."));
                back.Content = T("Đóng", "Close");
                action.Content = T("Mở Luma", "Open Luma");
                if (restart) action.Visibility = Visibility.Collapsed;
            }
        }
    }

    void DriverSkipped()
    {
        status.Text = T("Chưa xác nhận được PawnIO. LED và LCD vẫn dùng được. Mở Tổng quan → Nhiệt độ CPU để kiểm tra sau.",
            "PawnIO could not be confirmed. LED and LCD editing are available. Check Overview → CPU temperature later.");
    }

    // Draw the same XAML without showing a window or registering install handlers.
    void Capture(string file)
    {
        var panel = Find<Border>("Panel");
        panel.Measure(new Size(panel.Width, Double.PositiveInfinity));
        panel.Arrange(new Rect(panel.DesiredSize));
        panel.UpdateLayout();
        var bmp = new RenderTargetBitmap((int)Math.Ceiling(panel.ActualWidth),
            (int)Math.Ceiling(panel.ActualHeight), 96, 96, PixelFormats.Pbgra32);
        bmp.Render(panel);
        var png = new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bmp));
        using (var output = File.Open(file, FileMode.CreateNew)) png.Save(output);
    }

    static int SelfTest()
    {
        if (Payload(false, null, true) != 0 || Payload(true, null, true) != 0) return 1;
        using (var corrupt = new MemoryStream(new byte[] { 1, 2, 3 }))
            if (Matches(corrupt, Bundle.DriverHash)) return 2;
        if (Features(false, false) != "ADDLOCAL=LumaDesktop REMOVE=DesktopIcon,Login" ||
            Features(true, true) != "ADDLOCAL=LumaDesktop,DesktopIcon,Login" ||
            Features(true, false) != "ADDLOCAL=LumaDesktop,DesktopIcon REMOVE=Login" ||
            Features(false, true) != "ADDLOCAL=LumaDesktop,Login REMOVE=DesktopIcon") return 3;
        if (Success(1602) || Success(1223) || !Success(3010) || !Success(0)) return 4;
        foreach (Support state in Enum.GetValues(typeof(Support)))
        {
            bool missing = state == Support.Missing;
            if (OfferDriver(false, state, state) || OfferDriver(true, state, Support.Present) ||
                OfferDriver(true, state, state) != missing) return 5;
            foreach (bool en in new bool[] { false, true })
            {
                var page = new Setup(state, en, true);
                if (page.driver.IsEnabled != missing || page.driver.IsChecked != (state == Support.Present)
                    || page.login.IsChecked != false || page.desktop.IsChecked != true) return 6;
                page.Capture(state.ToString() + (en ? "-en.png" : "-vi.png"));
                page.view.Close();
            }
        }
        return 0;
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--self-test";
        try
        {
            if (test) return SelfTest();
            if (args.Length != 0) return 7;
            bool en = CultureInfo.CurrentCulture.TwoLetterISOLanguageName != "vi";
            var setup = new Setup(Detect(), en, false);
            setup.view.ShowDialog();
            return setup.finished ? 0 : 1602;
        }
        catch (Exception ex)
        {
            if (test) File.WriteAllText("setup-test.log", ex.ToString());
            else MessageBox.Show(ex.Message, "Luma Setup", MessageBoxButton.OK, MessageBoxImage.Error);
            return 10;
        }
    }
}
