// The program the player double-clicks: it starts the app with the Python that comes along, and says so when something is in the way.
// tools/pack.py compiles it with the C# compiler that is part of every Windows.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class Launcher
{
    const string Name = "FF12 Ivalice Item Tracker";

    static int Say(string text)
    {
        MessageBox.Show(text, Name, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return 1;
    }

    [STAThread]
    static int Main(string[] args)
    {
        string home = AppDomain.CurrentDomain.BaseDirectory, python = Path.Combine(home, @"app\python\pythonw.exe"), script = Path.Combine(home, @"app\server.py");
        if (!File.Exists(python) || !File.Exists(script))
            return Say("Some files are missing.\n\nExtract the whole zip into a folder first, then start the app from there.");
        string progress = Path.Combine(home, "my-progress"), error = Path.Combine(progress, "error.txt");
        try
        {
            Directory.CreateDirectory(progress);
            string probe = Path.Combine(progress, "probe.tmp");
            File.WriteAllText(probe, "");
            File.Delete(probe);
            File.Delete(error);
        }
        catch (Exception e)
        {
            if (!(e is IOException || e is UnauthorizedAccessException)) throw;
            return Say("The app cannot save your progress in this folder:\n" + home + "\n\nMove the folder somewhere else, for example into your Documents.");
        }
        try
        {
            string more = args.Length > 0 ? " \"" + string.Join("\" \"", args) + "\"" : "";
            using (Process p = Process.Start(new ProcessStartInfo(python, "\"" + script + "\"" + more) { WorkingDirectory = home, UseShellExecute = false }))
                if (p.WaitForExit(5000) && p.ExitCode != 0)
                    return Say("The app could not start." + (File.Exists(error) ? "\n\nThe reason is written down here:\n" + error : ""));
        }
        catch (System.ComponentModel.Win32Exception e)
        {
            return Say("Windows did not let the app start:\n" + e.Message + "\n\nIf your antivirus moved a file away, extract the zip again and allow the folder.");
        }
        return 0;
    }
}
