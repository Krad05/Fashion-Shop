using System.Diagnostics;
using System.Globalization;
using System.Text;

record ProductQuery(string? q, string? category_id, string? brand_id, string? gender,
    string? color, string? size, long? min, long? max, string? sort, string? status)
{
    static string Key(string? value) => string.Concat((value ?? "").Trim().ToLowerInvariant()
        .Replace('đ', 'd').Normalize(NormalizationForm.FormD)
        .Where(ch => CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark));

    public A List(Store s)
    {
        Check(min is null or >= 0 && max is null or >= 0 && !(min > max), "Khoảng giá không hợp lệ");
        Check(sort is null or "" or "new" or "asc" or "desc", "Sắp xếp không hợp lệ");
        var products = s.Products();
        if (this == new ProductQuery(null,null,null,null,null,null,null,null,null,null)) return products;
        var term = Key(q);
        var wantedColor = Key(color);
        var wantedSize = Key(size);
        var rows = new List<D>();
        foreach (var p in products.OfType<D>())
        {
            if (!string.IsNullOrEmpty(category_id) && p.S("category_id") != category_id ||
                !string.IsNullOrEmpty(brand_id) && p.S("brand_id") != brand_id ||
                !string.IsNullOrEmpty(gender) && p.S("gender") != gender ||
                !string.IsNullOrEmpty(status) && p.S("status") != status) continue;
            bool match = term == "" || Key(p.S("name")).Contains(term) || Key(p.S("product_code")).Contains(term);
            var prices = p.Rows("variants").Where(v =>
                (match || Key(v.S("sku")).Contains(term) || Key(v.S("barcode")).Contains(term)) &&
                (wantedColor == "" || Key(v.S("color")) == wantedColor) &&
                (wantedSize == "" || Key(v.S("size")) == wantedSize) &&
                v.N("selling_price") >= (min ?? 0) && v.N("selling_price") <= (max ?? long.MaxValue))
                .Select(v => v.N("selling_price")).ToArray();
            if (prices.Length == 0) continue;
            // Keep the full variant list for editing, price the matching selection only.
            p["price"] = p["price_from"] = prices.Min();
            p["price_to"] = prices.Max();
            rows.Add(p);
        }
        return new A(sort switch {
            "asc" => rows.OrderBy(p => p.N("price")),
            "desc" => rows.OrderByDescending(p => p.N("price")),
            "new" => rows.OrderByDescending(p => p.GetValue("created_at", BsonNull.Value)),
            _ => rows.AsEnumerable()
        });
    }
}
static class ProductImage
{
    public static readonly string Folder = Path.GetFullPath(Environment.GetEnvironmentVariable("FASHION_TEST") == "1" ? "../data/test-uploads" : "wwwroot/uploads");
    static string LocalFile(string url) => Path.Combine(Folder, Path.GetFileName(url));
    public static bool Exists(BsonValue value)
    {
        if (!value.IsString) return false;
        var src = value.AsString;
        if (src.StartsWith("grid:")) return int.TryParse(src[5..], out var n) && n is >= 0 and < 20;
        return System.Text.RegularExpressions.Regex.IsMatch(src, @"\A/uploads/[0-9a-f-]{36}\.(jpg|png|webp)\z")
            && File.Exists(LocalFile(src));
    }
    public static async Task<string> Upload(IFormFile file, CancellationToken ct)
    {
        Check(file.Length is > 12 and <= 5242880, "Ảnh tối đa 5 MB");
        Directory.CreateDirectory(Folder);
        var temp = Path.GetTempFileName();
        try
        {
            await using (var output = File.Create(temp)) await file.CopyToAsync(output, ct);
            var info = new ProcessStartInfo("node") {
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true,
                ArgumentList = {Path.GetFullPath("../verify-image.cjs"), temp}
            };
            using var worker = Process.Start(info)!;
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            try { await worker.WaitForExitAsync(timeout.Token); }
            catch (OperationCanceledException) { if (!worker.HasExited) worker.Kill(); throw; }
            var ext = (await worker.StandardOutput.ReadToEndAsync(ct)).Trim();
            Check(worker.ExitCode == 0 && ext is "jpg" or "png" or "webp", "Ảnh hỏng hoặc không phải PNG, JPEG, WebP hợp lệ");
            var url = "/uploads/" + Guid.NewGuid() + "." + ext;
            File.Move(temp, LocalFile(url));
            return url;
        }
        finally { File.Delete(temp); }
    }
}

