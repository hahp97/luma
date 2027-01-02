// Windows x64. Built with .NET Framework and the unmodified LibreHardwareMonitorLib.
// The installed service has no command channel. A connection receives one short
// temperature sample. The non-elevated client talks to Electron over stdio.
using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.ServiceProcess;
using System.Text;
using System.Threading;
using Microsoft.Win32;
using LibreHardwareMonitor.PawnIo;

sealed class LumaCpu : ServiceBase
{
    const string NameOfService = "LumaCpu";
    const string PipeName = "Luma.Cpu.Package.v1";
    const int IdleMilliseconds = 18000;
    readonly ManualResetEvent stop = new ManualResetEvent(false);
    Thread worker;

    LumaCpu()
    {
        ServiceName = NameOfService;
        AutoLog = false;
        CanStop = true;
    }

    static string Frame(string value)
    {
        return "1|" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture)
            + "|" + value;
    }

    static string Prerequisite()
    {
        using (var cpu = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0"))
        {
            if (cpu == null || (string)cpu.GetValue("VendorIdentifier") != "GenuineIntel") return "unsupported";
        }
        using (var driver = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\PawnIO"))
        {
            if (driver == null) return "missing";
        }
        return null;
    }

    // Same Intel package measurement as LibreHardwareMonitor v0.9.6 IntelCpu.Update.
    // Exclude invalid DTS reports. Never substitute a fixed junction temperature.
    static string Decode(uint target, uint status)
    {
        int maximum = (int)((target >> 16) & 255);
        int delta = (int)((status >> 16) & 127);
        if ((status & 0x80000000u) == 0 || maximum < 50 || maximum > 125 || maximum <= delta)
            return "unavailable";
        return (maximum - delta).ToString(CultureInfo.InvariantCulture);
    }

    // Only the two fixed, read-only Intel measurements. No arbitrary index, command,
    // fan, pump, mainboard, bus enumeration or power control is exposed.
    sealed class Package : IDisposable
    {
        IntelMsr reader;
        readonly Stopwatch last = new Stopwatch();
        string previous;

        public string Sample()
        {
            if (last.IsRunning && last.ElapsedMilliseconds < 1000) return previous;
            try
            {
                var reason = Prerequisite();
                if (reason != null) return Frame(reason);
                if (reader == null) reader = new IntelMsr();
                uint target, status, high;
                string result = reader.ReadMsr(0x1A2, out target, out high)
                    && reader.ReadMsr(0x1B1, out status, out high) ? Decode(target, status) : "unavailable";
                if (result == "unavailable") Dispose();
                previous = Frame(result);
            }
            catch
            {
                Dispose();
                previous = Frame("unavailable");
            }
            last.Restart();
            return previous;
        }

        public void Dispose()
        {
            if (reader != null) reader.Close();
            reader = null;
        }
    }

    static NamedPipeServerStream Publisher(string name, bool test)
    {
        var acl = new PipeSecurity();
        acl.SetAccessRuleProtection(true, false);
        acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null),
            PipeAccessRights.FullControl, AccessControlType.Deny));
        acl.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User,
            PipeAccessRights.FullControl, AccessControlType.Allow));
        if (!test)
            acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.InteractiveSid, null),
                PipeAccessRights.Read | PipeAccessRights.Synchronize, AccessControlType.Allow));
        return new NamedPipeServerStream(name, PipeDirection.Out, 1, PipeTransmissionMode.Byte,
            PipeOptions.Asynchronous, 0, 256, acl);
    }

    static void Publish(NamedPipeServerStream pipe, string value)
    {
        byte[] buffer = Encoding.ASCII.GetBytes(value + "\n");
        pipe.Write(buffer, 0, buffer.Length);
    }

    protected override void OnStart(string[] args)
    {
        stop.Reset();
        worker = new Thread(Serve) { IsBackground = true };
        worker.Start();
    }

    void Serve()
    {
        try
        {
            using (var sensor = new Package())
            while (!stop.WaitOne(0))
            {
                using (var pipe = Publisher(PipeName, false))
                {
                    var connection = pipe.BeginWaitForConnection(null, null);
                    using (var ready = connection.AsyncWaitHandle)
                    {
                        if (WaitHandle.WaitAny(new WaitHandle[] { stop, ready }, IdleMilliseconds) != 1)
                            break;
                        pipe.EndWaitForConnection(connection);
                    }
                    try { Publish(pipe, sensor.Sample()); }
                    catch (IOException) { /* The requesting desktop session ended. */ }
                }
            }
        }
        catch { /* Leave recovery to the next demand start. */ }
        finally { if (!stop.WaitOne(0)) ThreadPool.QueueUserWorkItem(delegate { Stop(); }); }
    }

    protected override void OnStop()
    {
        stop.Set();
        if (worker != null) worker.Join(2500);
    }

    static string Receive(string name)
    {
        using (var pipe = new NamedPipeClientStream(".", name, PipeDirection.In, PipeOptions.None,
            TokenImpersonationLevel.Anonymous))
        {
            pipe.Connect(2400);
            byte[] buffer = new byte[64];
            for (int i = 0; i < buffer.Length; i++)
            {
                int b = pipe.ReadByte();
                if (b == 10) return Encoding.ASCII.GetString(buffer, 0, i);
                if (b < 32 || b > 126) break;
                buffer[i] = (byte)b;
            }
            return Frame("offline");
        }
    }

    static string ReadLocal()
    {
        try
        {
            var reason = Prerequisite();
            if (reason != null) return Frame(reason);
            using (var registration = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\LumaCpu"))
                if (registration == null) return Frame("setup");
            using (var service = new ServiceController(NameOfService))
            {
                if (service.Status == ServiceControllerStatus.Stopped) service.Start();
            }
            return Receive(PipeName);
        }
        catch (UnauthorizedAccessException) { return Frame("denied"); }
        catch (InvalidOperationException) { return Frame("denied"); }
        catch { return Frame("offline"); }
    }

    // Anonymous test instance, no real sensor, service, registry or driver access.
    static int SelfTest()
    {
        if (typeof(IntelMsr).Assembly.GetManifestResourceInfo(
            "LibreHardwareMonitor.Resources.PawnIo.IntelMSR.bin") == null) return 3;
        if (Decode(100u << 16, 0x80000000u | (58u << 16)) != "42" ||
            Decode(100u << 16, 58u << 16) != "unavailable" ||
            Decode(0, 0x80000000u) != "unavailable" ||
            Decode(100u << 16, 0x80000000u | (110u << 16)) != "unavailable") return 1;
        var name = PipeName + "." + Guid.NewGuid().ToString("N");
        string frame = Frame("42"), received = null;
        using (var server = Publisher(name, true))
        {
            var connection = server.BeginWaitForConnection(null, null);
            var client = new Thread(delegate() { received = Receive(name); });
            client.Start();
            server.EndWaitForConnection(connection);
            Publish(server, frame);
            if (!client.Join(3000) || received != frame) return 2;
        }
        Console.WriteLine("CPU package decoding and local read-only pipe OK");
        return 0;
    }

    static int Main(string[] args)
    {
        if (args.Length != 1) return 2;
        switch (args[0])
        {
            case "--service":
                if (Environment.UserInteractive) return 2;
                Run(new LumaCpu());
                return 0;
            case "--stream":
                while (Console.ReadLine() == "sample") Console.WriteLine(ReadLocal());
                return 0;
            case "--self-test": return SelfTest();
            default: return 2;
        }
    }
}
