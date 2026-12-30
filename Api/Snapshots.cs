using System.Diagnostics;
using System.Text.RegularExpressions;
static class Snapshots
{
    static readonly bool test = Environment.GetEnvironmentVariable("FASHION_TEST") == "1";
    static string DirectoryName => test ? "test-backups" : "backups";
    static string Pointer => test ? "../data/test-db.txt" : "../data/active-db.txt";
    public static string Database => File.Exists(Pointer) ? File.ReadAllText(Pointer).Trim() : test ? "fashion_test" : "fashion_shop";
    static readonly SemaphoreSlim Gate = new(1);
    public static A List()
    {
        var dir = new DirectoryInfo("../" + DirectoryName);
        return !dir.Exists ? new A() : new A(dir.GetDirectories().Where(d => Regex.IsMatch(d.Name, @"^\d{4}-\d\d-\d\d(-\d+)?$") && File.Exists(Path.Combine(d.FullName, "shop.gz"))).OrderByDescending(d => d.LastWriteTimeUtc).Select(d => d.Name));
    }
    static async Task Run(string mode, string name = "")
    {
        var info = new ProcessStartInfo("node") { WorkingDirectory = Path.GetFullPath(".."), UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true };
        info.ArgumentList.Add("backup.cjs"); info.ArgumentList.Add(mode); if (name != "") info.ArgumentList.Add(DirectoryName + "/" + name);
        using var p = Process.Start(info)!; await p.StandardOutput.ReadToEndAsync(); await p.WaitForExitAsync(); Check(p.ExitCode == 0, "Không thể xử lý bản sao lưu");
    }
    public static async Task Execute(string mode, string name = "")
    {
        await Gate.WaitAsync(); try
        {
            if (mode == "restore")
            {
                Check(List().Contains(name), "Không tìm thấy bản sao");
                await Run("manual", name);
                await Run("activate", name);
            }
            else await Run(mode);
        }
        finally { Gate.Release(); }
    }
    public static async Task Schedule(CancellationToken token)
    {
        if (test) return;
        while (!token.IsCancellationRequested)
        {
            try { await Execute("daily"); }
            catch (Exception e) { Console.WriteLine("Backup: " + e.Message); await Task.Delay(60000, token); continue; }
            var now = DateTime.UtcNow.AddHours(7);
            await Task.Delay(now.Date.AddDays(1) - now, token);
        }
    }
}

