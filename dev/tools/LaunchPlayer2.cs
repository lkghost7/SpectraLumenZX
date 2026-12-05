using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class LaunchPlayer2
{
    private const string Player = "SpectraLumenZX-Player2";
    private const string Title = "Spectra Lumen ZX | Player 2";

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool SetWindowText(IntPtr window, string title);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);

    [STAThread]
    private static void Main()
    {
        bool firstLaunch;
        using (var launchLock = new Mutex(true, @"Local\SpectraLumenZX-Player2-Launcher", out firstLaunch))
        {
            if (!firstLaunch)
                return;

            try
            {
                IntPtr window = FindPlayerWindow();
                if (window == IntPtr.Zero)
                    window = StartPlayer();

                if (IsIconic(window))
                    ShowWindowAsync(window, 9); // SW_RESTORE
                SetForegroundWindow(window);
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                launchLock.ReleaseMutex();
            }
        }
    }

    private static IntPtr FindPlayerWindow()
    {
        IntPtr window = IntPtr.Zero;
        foreach (Process process in Process.GetProcessesByName(Player))
        {
            using (process)
            {
                if (window == IntPtr.Zero)
                    window = process.MainWindowHandle;
            }
        }
        return window;
    }

    private static IntPtr StartPlayer()
    {
        string original = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, @"..\..\SpectraLumenZX.exe"));
        string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Player);
        string executable = Path.Combine(home, Player + ".exe");
        string profile = Path.Combine(home, "Profile");

        Directory.CreateDirectory(profile);
        File.Copy(original, executable, true);

        var start = new ProcessStartInfo(executable, "--many --frame")
        {
            WorkingDirectory = home,
            UseShellExecute = false
        };
        start.EnvironmentVariables["LOCALAPPDATA"] = profile;

        // The shipped build uses a fixed IPC port even in --many mode. Keep it free for the primary copy.
        var primaryPort = new TcpListener(IPAddress.Loopback, 50517);
        primaryPort.ExclusiveAddressUse = true;
        try
        {
            try { primaryPort.Start(); }
            catch (SocketException error)
            {
                if (error.SocketErrorCode != SocketError.AddressAlreadyInUse && error.SocketErrorCode != SocketError.AccessDenied)
                    throw;
            }

            using (Process launcher = Process.Start(start))
            {
                for (int attempt = 0; attempt < 120 && !launcher.HasExited; attempt++)
                {
                    IntPtr window = FindPlayerWindow();
                    if (window != IntPtr.Zero)
                    {
                        SetWindowText(window, Title);
                        // WebView2 starts the application's IPC listener asynchronously after the window opens.
                        Thread.Sleep(4000);
                        return window;
                    }
                    Thread.Sleep(250);
                }
            }

            throw new InvalidOperationException("Окно Player 2 не открылось.");
        }
        finally
        {
            primaryPort.Stop();
        }
    }
}
