// Build-time tool. Only run on a fresh, unsigned staging copy of electron.exe.
using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;

static class LumaIcon
{
    private const int Icon = 3, Group = 14;
    private delegate bool ResourceName(IntPtr file, IntPtr type, IntPtr name, IntPtr data);
    private delegate bool ResourceLanguage(IntPtr file, IntPtr type, IntPtr name, ushort language, IntPtr data);

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadLibraryEx(string path, IntPtr reserved, uint flags);
    [DllImport("kernel32")]
    private static extern bool FreeLibrary(IntPtr file);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool EnumResourceNames(IntPtr file, int type, ResourceName visit, IntPtr data);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool EnumResourceLanguages(IntPtr file, int type, int name, ResourceLanguage visit, IntPtr data);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr BeginUpdateResource(string path, bool deleteAll);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool UpdateResource(IntPtr update, int type, int id, ushort language, byte[] data, int size);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool EndUpdateResource(IntPtr update, bool discard);

    private static void Check(bool ok)
    {
        if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error());
    }

    static void Main(string[] args)
    {
        string exe = args[0];
        byte[] ico = File.ReadAllBytes(args[1]);
        int count = BitConverter.ToUInt16(ico, 4);
        if (BitConverter.ToUInt32(ico, 0) != 0x10000 || count == 0 || count > 64)
            throw new InvalidDataException("Invalid Luma icon");

        // Read the existing application icon ID and locale without executing Electron.
        int id = -1;
        ushort locale = 0;
        IntPtr file = LoadLibraryEx(exe, IntPtr.Zero, 0x22); // DATAFILE | IMAGE_RESOURCE
        Check(file != IntPtr.Zero);
        try
        {
            Check(EnumResourceNames(file, Group, (module, type, name, data) => {
                long key = name.ToInt64();
                if (key >= 0 && key <= 65535 && (id < 0 || key < id)) id = (int)key;
                return true;
            }, IntPtr.Zero));
            if (id < 0) throw new InvalidDataException("No numbered icon group in Electron");
            Check(EnumResourceLanguages(file, Group, id, (module, type, name, lang, data) => {
                locale = lang;
                return true;
            }, IntPtr.Zero));
        }
        finally { FreeLibrary(file); }

        IntPtr update = BeginUpdateResource(exe, false);
        Check(update != IntPtr.Zero);
        bool discard = true;
        try
        {
            // In a group resource each ICO file offset becomes a two-byte RT_ICON ID.
            var group = new byte[6 + count * 14];
            Array.Copy(ico, group, 6);
            for (int i = 0; i < count; i++)
            {
                int entry = 6 + i * 16;
                int length = BitConverter.ToInt32(ico, entry + 8);
                int offset = BitConverter.ToInt32(ico, entry + 12);
                var image = new byte[length];
                Array.Copy(ico, offset, image, 0, length);
                ushort iconId = (ushort)(1000 + i);
                Array.Copy(ico, entry, group, 6 + i * 14, 12);
                Array.Copy(BitConverter.GetBytes(iconId), 0, group, 18 + i * 14, 2);
                Check(UpdateResource(update, Icon, iconId, locale, image, length));
            }
            Check(UpdateResource(update, Group, id, locale, group, group.Length));
            discard = false;
        }
        finally { Check(EndUpdateResource(update, discard)); }
        Console.WriteLine("Luma icon: {0} sizes, group {1}, locale {2}", count, id, locale);
    }
}
