static class Returns
{
    public static void Request(Store s, D o, D b)
    {
        var date = o.GetValue("delivered_at", o.GetValue("completed_at", o["created_at"])).ToUniversalTime();
        Check(o.S("order_status") is "completed" or "partially_returned" && date >= DateTime.UtcNow.AddDays(-7), "Đơn chưa hoàn tất hoặc quá hạn 7 ngày");
        Check(o.S("return_status") != "pending" && o.N("due") == 0 && o.N("pending_refund") == 0, "Hoàn tất yêu cầu và thanh toán trước đó trước");
        var reason = b.S("reason").Trim(); Check(reason != "", "Cần lý do");
        if (!o.Contains("returns")) o["returns"] = new A();
        var request = New().Add("by", s.User["full_name"]).Add("reason", reason).Add("status", "pending").Add("items", new A());
        var rows = b.Contains("items") ? b.Rows() : new[] { b };
        foreach (var row in rows)
        {
            var sku = row.S("sku"); var qty = row.N("qty"); var sold = o.Rows().FirstOrDefault(x => x.S("sku") == sku);
            Check(sold != null && qty > 0 && qty + sold.N("returned") <= sold.N("quantity") && !request.Rows().Any(t => t.S("sku") == sku), "SKU hoặc số lượng trả không hợp lệ");
            Check(row.S("kind") is "return" or "exchange", "Chọn hình thức");
            request["items"].AsBsonArray.Add(new D("sku", sku).Add("qty", qty).Add("kind", row.S("kind")).Add("replacement", row.S("replacement")).Add("condition", row.S("condition", "good")));
        }
        Check(request.Rows().Any(), "Chọn hàng đổi/trả");
        o["returns"].AsBsonArray.Add(request); o["return_status"] = "pending"; o["reason"] = reason; Copy(o, request.Rows().First(), "kind sku qty");
    }
    public static void Decide(Store s, D o, D b, bool approved)
    {
        Check(o.S("return_status") == "pending");
        if (!o.Contains("returns"))
        {
            var legacy = new D("reason", o.S("reason")).Add("sku", o.S("sku")).Add("kind", o.S("kind")).Add("qty", o.N("qty")); o["return_status"] = ""; Request(s, o, legacy);
        }
        var request = o.Rows("returns").Last();
        request["reviewer"] = s.User["full_name"]; request["reviewed_at"] = DateTime.UtcNow;
        request["status"] = o["return_status"] = approved ? "approved" : "rejected"; if (!approved) return;
        long credit = 0, extra = 0, returnedCost = 0, replacementCost = 0;
        foreach (var line in request.Rows())
        {
            var sold = o.Rows().Single(t => t.S("sku") == line.S("sku"));
            var review = b.Rows().FirstOrDefault(x => x.S("sku") == line.S("sku")) ?? b;
            var q = line.N("qty"); var start = sold.N("returned"); var n = sold.N("quantity"); Check(q + start <= n);
            bool bad = review.S("condition", line.S("condition")) == "damaged"; line["condition"] = bad ? "damaged" : "good";
            s.Move(sold["variant_id"], bad ? 0 : q, 0, bad ? "damaged" : "return", o["_id"], bad ? q : 0);
            var net = sold.N("subtotal", sold.N("unit_price") * n) - sold.N("line_discount");
            if (!o.Contains("promotion_id") && o.N("discount_amount") > 0 && o.S("promotion_code") != "FREESHIP")
                net -= (long)((decimal)net * o.N("discount_amount") / o.N("subtotal"));
            var value = (long)((decimal)net * (start + q) / n) - (long)((decimal)net * start / n);
            credit += value; line["credit"] = value; returnedCost += sold.N("cost_price") * q; sold["returned"] = start + q;
            if (line.S("kind") == "exchange")
            {
                var replacement = s.Find("product_variants", "sku", review.S("replacement", line.S("replacement")).Trim().ToUpperInvariant()) ?? throw new BadHttpRequestException("Không có SKU thay thế");
                Check(s.Get("products", replacement["product_id"]).S("status") == "active", "SKU đã ngừng bán");
                s.Move(replacement["_id"], -q, 0, "exchange", o["_id"]);
                extra += q * replacement.N("selling_price"); replacementCost += q * replacement.N("cost_price");
                line["replacement"] = replacement["sku"]; line["replacement_price"] = replacement["selling_price"]; line["replacement_name"] = s.Get("products", replacement["product_id"])["name"]; o["replacement"] = replacement["sku"];
            }
        }
        if (b.S("shop_fault") == "yes" && o.N("shipping_refund") == 0)
        {
            var fee = Math.Max(0, o.N("shipping_fee") - o.N("shipping_discount")); credit += fee; o["shipping_refund"] = fee; request["shipping_refund"] = fee;
        }
        request["credit"] = credit; request["extra"] = extra;
        o["returned_cost"] = o.N("returned_cost") + returnedCost; o["replacement_cost"] = o.N("replacement_cost") + replacementCost;
        var all = o.Rows().All(t => t.N("quantity") == t.N("returned"));
        o["order_status"] = all ? "returned" : "partially_returned";
        if (credit > extra) { o["pending_refund"] = credit - extra; s.Pay(o, "refund_pending"); }
        else if (extra > credit) { o["due"] = extra - credit; s.Pay(o, "balance_due"); }
    }
    public static void Settle(Store s, D o, string action)
    {
        bool refund = action == "refund"; var key = refund ? "pending_refund" : "due"; var amount = o.N(key); Check(amount > 0, "Không còn khoản chờ xử lý");
        var k = refund ? "refund" : "extra_paid"; o[k] = o.N(k) + amount; o[key] = 0;
        if (!o.Contains("settlements")) o["settlements"] = new A();
        o["settlements"].AsBsonArray.Add(New().Add("by", s.User["full_name"]).Add("action", action).Add("amount", amount));
        s.Pay(o, o.N("refund") == 0 ? "paid" : o.N("refund") >= o.N("total_amount") + o.N("extra_paid") ? "refunded" : "partially_refunded");
    }
}
