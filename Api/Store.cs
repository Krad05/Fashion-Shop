global using MongoDB.Bson;
global using MongoDB.Driver;
global using D = MongoDB.Bson.BsonDocument;
global using A = MongoDB.Bson.BsonArray;
global using static Fields;
global using System.Text.Json;
static class Fields
{
    public static string S(this D d, string k, string fallback = "") => d.GetValue(k, BsonNull.Value) is { IsBsonNull: false } v ? v.ToString() ?? fallback : fallback;
    public static long N(this D d, string k, long fallback = 0) => long.TryParse(d.S(k), out var n) ? n : fallback;
    public static IEnumerable<D> Rows(this D d, string k = "items") => d.GetValue(k, new A()).AsBsonArray.Select(x => x.AsBsonDocument);
    public static void Check(bool ok, string message = "Dữ liệu không hợp lệ", int status = 400) { if (!ok) throw new BadHttpRequestException(message, status); }
    public static ObjectId Id(string s) { Check(ObjectId.TryParse(s, out var i), "Mã không hợp lệ"); return i; }
    public static D New() => new() { { "_id", ObjectId.GenerateNewId() }, { "created_at", DateTime.UtcNow } };
    public static object? Plain(BsonValue v) => v switch
    {
        D d => d.Where(e => e.Name != "password_hash").ToDictionary(e => e.Name, e => Plain(e.Value)),
        A a => a.Select(Plain).ToArray(),
        BsonObjectId i => i.ToString(),
        BsonDateTime t => t.ToUniversalTime(),
        _ => BsonTypeMapper.MapToDotNetValue(v)
    };
    public static D Body(JsonElement b) { Check(b.ValueKind == JsonValueKind.Object && !b.GetRawText().Contains("\"$")); return D.Parse(b.GetRawText()); }
    public static string Code() => Guid.NewGuid().ToString("N")[..9].ToUpperInvariant();
    public static void Copy(D target, D from, string fields) { foreach (var k in fields.Split(' ')) if (from.Contains(k)) { Check(from[k].IsString || from[k].IsNumeric); target[k] = from[k]; } }
}
class Store(IMongoDatabase db, IClientSessionHandle session)
{
    public IClientSessionHandle Session => session;
    IMongoCollection<D> Col(string c) => db.GetCollection<D>(c);
    public List<D> All(string c, D? q = null) => Col(c).Find(session, q ?? new D()).ToList();
    public D? Find(string c, string k, BsonValue v) => Col(c).Find(session, new D(k, v)).FirstOrDefault();
    public D Get(string c, BsonValue id) => Find(c, "_id", id) ?? throw new BadHttpRequestException("Không tìm thấy dữ liệu", 404);
    public D Save(string c, D d) { Col(c).ReplaceOne(session, new D("_id", d["_id"]), d, new ReplaceOptions { IsUpsert = true }); return d; }
    public void Remove(string c, D q) => Col(c).DeleteMany(session, q);
    public D User = new();
    public string Role => User.S("role");
    public bool Manager => Role is "ADMIN" or "MANAGER";
    public bool Sales => Manager || Role == "SALES";
    public bool Warehouse => Manager || Role == "WAREHOUSE";
    public void Allow(bool ok) => Check(ok, "Bạn không có quyền thực hiện", 403);
    public void Log(string action, string info) => Save("audit_logs", New().Add("action", action).Add("description", info).Add("email", User.S("email")));
    public D Config() => All("settings").FirstOrDefault() ?? New().Add("fee", 30000);
    public A Products(string? id = null)
    {
        var result = new A();
        var selected = All("product_variants", id == null ? null : new D("product_id", Id(id)));
        var stock = All("inventory", id == null ? null : new D("variant_id", new D("$in", new A(selected.Select(x => x["_id"]))))).ToDictionary(i => i["variant_id"]);
        var variants = selected.ToLookup(i => i["product_id"]);
        var hidden = All("categories", new D("status", "hidden")).Select(c => c["_id"]).ToHashSet();
        foreach (var p in All("products", id == null ? null : new D("_id", Id(id))))
        {
            if (!Warehouse && !Sales && (p.S("status") != "active" || hidden.Contains(p.GetValue("category_id", "")))) continue;
            var list = new A();
            foreach (var v in variants[p["_id"]])
            {
                var x = stock[v["_id"]];
                v["available"] = x["available_quantity"];
                if (Warehouse || Sales) { v["quantity"] = x["quantity"]; v["min_stock"] = x["min_stock"]; v["damaged"] = x.N("damaged"); }
                if (!Warehouse) v.Remove("cost_price");

                list.Add(v);
            }
            p["variants"] = list; p.Remove("_demo_cost_price"); result.Add(p);
        }
        return result;
    }
    public D Product(D body, string? id = null)
    {
        Allow(Manager);
        var p = id == null ? New().Add("product_code", "P" + Code()).Add("slug", Code()).Add("status", "active").Add("images", new A()).Add("gender", "unisex").Add("description", "") : Get("products", Id(id));
        Copy(p, body, "name description material gender status care"); Check(p.S("status") is "active" or "hidden", "Chọn trạng thái sản phẩm");
        foreach (var k in new[] { "category", "brand" }) if (body.Contains(k + "_id")) { if (body.S(k + "_id") == "") p.Remove(k + "_id"); else p[k + "_id"] = Get(k == "brand" ? "brands" : "categories", Id(body.S(k + "_id")))["_id"]; }
        if (body.Contains("images")) { Check(body["images"].AsBsonArray.All(ProductImage.Exists), "Ảnh không tồn tại, vui lòng tải lại"); p["images"] = body["images"]; }
        var price = body.N("price", p.N("price")); Check(!string.IsNullOrWhiteSpace(p.S("name")) && price is > 0 and <= 1000000000, "Cần tên và giá hợp lệ");
        p["name"] = p.S("name").Trim();
        if (body.Contains("variants")) Check(body["variants"].AsBsonArray.All(t => t.IsBsonDocument), "Biến thể không hợp lệ");
        var ids = new HashSet<ObjectId>();
        var old = All("product_variants", new D("product_id", p["_id"]));
        if (old.Count == 0 && !body.Rows("variants").Any()) body["variants"] = new A { new D("sku", p["product_code"]).Add("color", "Mặc định").Add("size", "Free") };
        foreach (var item in body.Rows("variants"))
        {
            var fresh = item.S("_id") == "";
            var v = fresh ? New().Add("product_id", p["_id"]).Add("status", "active") : Get("product_variants", Id(item.S("_id")));
            Check(v["product_id"] == p["_id"] && ids.Add(v["_id"].AsObjectId), "Biến thể không thuộc sản phẩm hoặc bị lặp");
            Copy(v, item, "color size barcode"); foreach (var k in new[] { "quantity", "cost_price", "min_stock", "selling_price" }) if (item.Contains(k)) Check(item.N(k, -1) >= 0, "Giá, số lượng và ngưỡng cần là số nguyên không âm"); Check(v.S("color").Trim() != "" && v.S("size").Trim() != "" && item.N("quantity") is >= 0 and <= 1000000, "Kiểm tra màu, size và tồn đầu");
            v["color"] = v.S("color").Trim();
            v["size"] = v.S("size").Trim();
            if (v.Contains("barcode")) v["barcode"] = v.S("barcode").Trim().ToUpperInvariant();
            v["sku"] = item.S("sku", v.S("sku")).Trim().ToUpperInvariant(); Check(v.S("sku") != "", "Thiếu SKU");
            Check(Find("product_variants", "sku", v["sku"]) is not D existing || existing["_id"] == v["_id"], "SKU bị trùng");
            Check(Find("product_variants", "barcode", v["sku"]) is not D match || match["_id"] == v["_id"], "SKU trùng barcode"); if (v.S("barcode") != "") Check(Find("product_variants", "sku", v.S("barcode").ToUpperInvariant()) is not D same || same["_id"] == v["_id"], "Barcode trùng SKU"); if (v.S("barcode") != "") Check(Find("product_variants", "barcode", v["barcode"]) is not D other || other["_id"] == v["_id"], "Barcode bị trùng"); var value = item.N("selling_price", fresh ? price : v.N("selling_price")); Check(value is > 0 and <= 1000000000 && item.N("cost_price") is >= 0 and <= 1000000000);
            if (!fresh && value != v.N("selling_price")) Log("PRICE", v.S("sku") + " " + v.N("selling_price") + " → " + value);
            v["selling_price"] = value; if (!fresh && item.N("cost_price", v.N("cost_price")) != v.N("cost_price")) Log("COST", v.S("sku") + " " + v.N("cost_price") + " → " + item.N("cost_price")); v["cost_price"] = item.N("cost_price", v.N("cost_price"));
            Save("product_variants", v);
            var x = fresh ? New().Add("variant_id", v["_id"]).Add("quantity", 0).Add("reserved_quantity", 0).Add("available_quantity", 0) : Find("inventory", "variant_id", v["_id"])!;
            x["min_stock"] = item.N("min_stock", x.N("min_stock", 5)); Check(x.N("min_stock") >= 0); Save("inventory", x);
            if (fresh && item.N("quantity") > 0) Move(v["_id"], item.N("quantity"), 0, "opening", p["_id"]);
        }
        if (!body.Rows("variants").Any() && price != p.N("price")) foreach (var v in old) { Log("PRICE", v.S("sku") + " " + v.N("selling_price") + " → " + price); v["selling_price"] = price; Save("product_variants", v); }
        Check(All("product_variants", new D("product_id", p["_id"])).GroupBy(v => (v.S("color").Trim().ToUpperInvariant(), v.S("size").Trim().ToUpperInvariant())).All(g => g.Count() == 1), "Màu và kích thước bị trùng"); var prices = All("product_variants", new D("product_id", p["_id"])).Select(x => x.N("selling_price"));
        p["price"] = p["price_from"] = prices.Min(); p["price_to"] = prices.Max();
        return Save("products", p);
    }
    public D Delete(string id)
    {
        Allow(Manager); var p = Get("products", Id(id)); var vs = All("product_variants", new D("product_id", p["_id"]));
        if (vs.Any(v => Find("drafts", "items.variant_id", v["_id"]) != null) || Find("orders", "items.product_id", p["_id"]) != null || vs.Any(v => Find("stock_movements", "variant_id", v["_id"]) != null || Find("purchase_orders", "items.variant_id", v["_id"]) != null || Find("counts", "variant_id", v["_id"]) != null))
        {
            p["status"] = "hidden"; return Save("products", p);
        }
        foreach (var v in vs) Remove("inventory", new D("variant_id", v["_id"]));
        Remove("product_variants", new D("product_id", p["_id"])); Remove("products", new D("_id", p["_id"])); return new D("status", "deleted");
    }
    public void Move(BsonValue vid, long change, long held, string type, BsonValue reference, long damage = 0)
    {
        var x = Find("inventory", "variant_id", vid)!;
        if (change != 0) x["stock_revision"] = x.N("stock_revision") + 1;
        var before = x.N("quantity"); x["damaged"] = x.N("damaged") + damage; Check(x.N("damaged") >= 0);
        x["quantity"] = checked(x.N("quantity") + change); x["reserved_quantity"] = x.N("reserved_quantity") + held;
        x["available_quantity"] = x.N("quantity") - x.N("reserved_quantity");
        Check(x.N("available_quantity") >= 0 && x.N("reserved_quantity") >= 0, "Tồn khả dụng không đủ");
        Save("inventory", x);
        Save("stock_movements", New().Add("actor", User.S("full_name")).Add("before", before).Add("after", x["quantity"]).Add("available_after", x["available_quantity"]).Add("damaged_change", damage).Add("variant_id", vid).Add("quantity_change", change).Add("reserved_change", held).Add("movement_type", type).Add("reference_id", reference).Add("created_by", User["_id"]));
    }
}


