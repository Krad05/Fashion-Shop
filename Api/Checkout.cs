static class Checkout
{
    public static D Draft(this Store s, D b)
    {
        s.Allow(s.Sales);
        var d = b.S("_id") == "" ? New().Add("code", "TMP" + Code()).Add("created_by", s.User["_id"]).Add("status", "draft") : s.Get("drafts", Id(b.S("_id")));
        s.Allow(d["created_by"] == s.User["_id"]); Check(d.S("status") is "draft" or "failed", "Phiếu đã đóng");
        Check(d.N("revision") == b.N("revision"), "Hóa đơn đã thay đổi. Mở lại trang.");
        Copy(d, b, "customer_id promotion_code payment_method note cash reason");
        Check(d.S("payment_method", "cash") is "cash" or "bank_transfer", "Chọn phương thức thanh toán tại quầy");
        if (d.S("customer_id") != "") s.Get("customers", Id(d.S("customer_id")));
        var items = new A();
        foreach (var t in b.Rows())
        {
            var v = s.Get("product_variants", Id(t.S("variant_id")));
            Check(t.N("quantity") is > 0 and <= 100000 && !items.Any(x => x["variant_id"] == v["_id"]));
            items.Add(new D("variant_id", v["_id"]).Add("quantity", t.N("quantity")));
        }
        d["items"] = items; d["revision"] = d.N("revision") + 1;
        d["status"] = b.S("status") switch { "failed" => "failed", "discarded" => "discarded", _ => "draft" };
        if (d.S("status") == "failed") { Check(d.S("reason").Trim() != "", "Nhập lý do"); s.Log("POS_FAILED", d.S("code") + " " + d.S("reason")); }
        return s.Save("drafts", d);
    }
    public static D Issue(this Store s, D b)
    {
        s.Allow(s.Warehouse);
        var d = New().Add("code", "PX" + Code()).Add("by", s.User["full_name"]).Add("note", b.S("note")).Add("items", new A());
        Check(b.S("note").Trim() != "" && b.Rows().Any(), "Cần lý do và mặt hàng");
        var seen = new HashSet<string>();
        foreach (var l in b.Rows())
        {
            var v = s.Get("product_variants", Id(l.S("variant_id"))); var q = l.N("quantity"); Check(q is > 0 and <= 100000);
            Check(seen.Add(v.S("sku")), "SKU bị trùng trong phiếu xuất");
            s.Move(v["_id"], -q, 0, "issue", d["_id"]);
            d["items"].AsBsonArray.Add(new D("sku", v["sku"]).Add("quantity", q));
        }
        return s.Save("issues", d);
    }
    public static void Ticket(this Store s, D o, string kind)
    {
        var d = New().Add("code", "PX" + Code()).Add("by", s.User["full_name"]).Add("order_id", o["_id"]).Add("note", kind + " " + o.S("order_code"));
        d["items"] = new A(o.Rows().Select(t => new D("sku", t["sku"]).Add("quantity", t["quantity"])));
        o["issue_code"] = d["code"]; s.Save("issues", d);
    }
    public static void Customer(this Store s, D o, D b, bool pos)
    {
        o["channel"] = pos ? "pos" : "online";
        if (pos)
        {
            if (b.S("customer_id") != "")
            {
                var c = s.Get("customers", Id(b.S("customer_id"))); o["customer_id"] = c["_id"]; o["buyer"] = c["full_name"]; o["buyer_phone"] = c.S("phone");
            }
        }
        else o["customer_id"] = s.User["customer_id"];
    }
    public static long Apply(this Store s, D o, D m, long total, long fee, bool preview)
    {
        Check(m.S("channel", "all") == "all" || m.S("channel") == o.S("channel"), "Mã không dùng cho kênh bán này");
        bool first = m.S("audience") == "new" || m.S("code") == "WELCOME10";
        if (first || m.N("per_customer") > 0)
        {
            Check(o.Contains("customer_id"), "Vui lòng chọn khách hàng");
            var past = s.All("orders", new D("customer_id", o["customer_id"])).Where(x => x.S("order_status") != "cancelled").ToList();
            Check(!first || !past.Any(), "Mã chỉ dùng cho khách hàng mới");
            Check(m.N("per_customer") == 0 || past.Count(x => x.S("promotion_code") == m.S("code")) < m.N("per_customer"), "Khách đã dùng hết lượt");
        }
        string scope = m.S("scope", "all");
        long eligible = 0;
        foreach (var t in o.Rows())
        {
            var ok = scope == "all" || (scope == "product" ? t.S("product_id") : s.Get("products", t["product_id"]).S(scope + "_id")) == m.S("target");
            t["eligible"] = ok; if (ok) eligible += t.N("subtotal");
        }
        Check(eligible > 0, "Không có sản phẩm thuộc phạm vi mã");
        var discount = Math.Min(m.N("max_discount", eligible), m.S("type") switch { "percentage" => (long)((decimal)eligible * m.N("value") / 100), "shipping" => Math.Min(fee, m.N("value")), _ => Math.Min(eligible, m.N("value")) });
        Check(discount > 0, "Mã không áp dụng"); o["promotion_id"] = m["_id"]; o["shipping_discount"] = m.S("type") == "shipping" ? discount : 0;
        long sum = 0, allocated = 0;
        foreach (var t in o.Rows().Where(x => x["eligible"].AsBoolean))
        {
            sum += t.N("subtotal"); long share = (long)((decimal)sum * (discount - o.N("shipping_discount")) / eligible);
            t["line_discount"] = share - allocated; allocated = share;
        }
        if (!preview) { m["used_count"] = m.N("used_count") + 1; s.Save("promotions", m); }
        return discount;
    }
    public static void ReleasePromo(this Store s, D o)
    {
        if (o.Contains("promotion_id"))
        {
            var m = s.Get("promotions", o["promotion_id"]); m["used_count"] = Math.Max(0, m.N("used_count") - 1); s.Save("promotions", m);
        }
    }
    public static void Receive(this Store s, D line, D po)
    {
        var v = s.Get("product_variants", line["variant_id"]); var old = v.N("cost_price"); var q = line.N("quantity");
        var current = s.Find("inventory", "variant_id", v["_id"])!.N("quantity");
        long avg = (long)Math.Round(((decimal)current * old + (decimal)q * line.N("unit_cost")) / (current + q), MidpointRounding.AwayFromZero);
        s.Move(v["_id"], q, 0, "purchase_in", po["_id"]);
        v["cost_price"] = avg; s.Save("product_variants", v);
        line["cost_before"] = old; line["cost_after"] = avg;
        s.Log("COST", po.S("purchase_order_code") + " " + v.S("sku") + " " + old + " → " + avg);
    }
}
