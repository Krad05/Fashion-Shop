static class Business
{
    public static D Order(this Store s, D b, bool preview = false, bool purchase = false)
    {
        bool pos = b.S("channel") == "pos";
        s.Allow(purchase ? s.Warehouse : pos ? s.Sales : s.Role == "CUSTOMER");
        if (!purchase && !pos)
        {
            Check(b.S("delivery", "ship") is "ship" or "pickup", "Chọn hình thức giao hàng hợp lệ");
            if (b.Contains("payment_method")) Check(b.S("payment_method") is "cod" or "bank_transfer", "Chọn phương thức thanh toán");
        }
        var o = New().Add("created_by", s.User["_id"]); if (!purchase) s.Customer(o, b, pos); var lines = new A(); long total = 0;
        if (!purchase && !preview && !pos && b.Contains("quote_id"))
        {
            var quoteId = Id(b.S("quote_id"));
            Check(s.All("orders", new D("customer_id", o["customer_id"]).Add("quote_id", quoteId)).Count == 0,
                "Báo giá này đã được đặt. Hãy kiểm tra đơn hàng của bạn.", 409);
            o["quote_id"] = quoteId;
        }
        D? draft = null;
            if (pos && b.S("draft_id") != "")
            {
                draft = s.Get("drafts", Id(b.S("draft_id"))); s.Allow(draft["created_by"] == s.User["_id"]);
                Check(draft.S("status") is "draft" or "failed" && draft.N("revision") == b.N("revision"), "Hóa đơn đã đóng hoặc thay đổi");
                Check(draft.Rows().Count() == b.Rows().Count() && b.Rows().All(t => draft.Rows().Any(l => l.S("variant_id") == t.S("variant_id") && l.N("quantity") == t.N("quantity"))), "Hãy lưu hóa đơn trước khi thu tiền");
                Check(draft.S("payment_method", "cash") == b.S("payment_method", "cash")
                    && draft.S("customer_id") == b.S("customer_id")
                    && draft.S("promotion_code").Trim().ToUpperInvariant() == b.S("promotion_code").Trim().ToUpperInvariant(),
                    "Hãy lưu khách hàng, mã giảm giá và phương thức thanh toán trước khi chốt");
            }
        foreach (var t in b.Rows())
        {
            var v = s.Get("product_variants", Id(t.S("variant_id"))); var p = s.Get("products", v["product_id"]);
            Check(v.S("status", "active") == "active" && p.S("status") == "active" && (!p.Contains("category_id") || s.Get("categories", p["category_id"]).S("status") == "active"), "Đã ngừng bán");
            long qty = t.N("quantity"), price = purchase ? t.N("unit_cost") : v.N("selling_price");
            Check(qty is > 0 and <= 100000 && price is > 0 and <= 1000000000 && !lines.Any(l => l["variant_id"] == v["_id"]), "Kiểm tra số lượng, giá hoặc SKU trùng");
            total = checked(total + qty * price);
            lines.Add(new D("variant_id", v["_id"]).Add("product_id", p["_id"]).Add("product_name", p["name"]).Add("sku", v["sku"]).Add("color", v["color"]).Add("size", v["size"]).Add("quantity", qty).Add(purchase ? "unit_cost" : "unit_price", price).Add("cost_price", v["cost_price"]).Add("subtotal", qty * price));
            if (preview) Check(s.Find("inventory", "variant_id", v["_id"])!.N("available_quantity") >= qty, "Không đủ tồn kho"); if (!purchase && !preview) s.Move(v["_id"], pos ? -qty : 0, pos ? 0 : qty, pos ? "POS" : "reserve", o["_id"]);
        }
        Check(lines.Count > 0, "Chưa có sản phẩm"); o["items"] = lines; o["total_amount"] = total; o["note"] = b.S("note");
        if (purchase)
        {
            var supplier = s.Get("suppliers", Id(b.S("supplier_id"))); Check(supplier.S("status") == "active");
            return s.Save("purchase_orders", o.Add("supplier_id", supplier["_id"]).Add("purchase_order_code", "PO" + Code()).Add("status", "pending"));
        }
        o["delivery"] = b.S("delivery", "ship"); var fee = pos || b.S("delivery") == "pickup" ? 0 : s.Config().N("fee"); long discount = 0;
        var promo = b.S("promotion_code").Trim().ToUpperInvariant();
        if (promo != "")
        {
            var m = s.Find("promotions", "code", promo) ?? throw new BadHttpRequestException("Mã không tồn tại");
            Check(m.S("status") == "active" && m["starts_at"].ToUniversalTime() <= DateTime.UtcNow && m["ends_at"].ToUniversalTime() >= DateTime.UtcNow && m.N("usage_limit") > m.N("used_count") && total >= m.N("min_order_value"), "Mã hết hạn hoặc chưa đủ điều kiện");
            discount = s.Apply(o, m, total, fee, preview);
        }
        o["promotion_code"] = promo; o["subtotal"] = total; o["discount_amount"] = discount; o["shipping_fee"] = fee; o["total_amount"] = total + fee - discount;
        if (preview) { foreach (var line in o.Rows()) line.Remove("cost_price"); return o; }
        if (b.Contains("expected")) Check(b.N("expected") == o.N("total_amount"), "Giá đã thay đổi, hãy kiểm tra lại");

        var method = b.S("payment_method"); Check(method == "bank_transfer" || method == (pos ? "cash" : "cod"), "Chọn phương thức thanh toán");
        if (!pos)
        {
            Check(System.Text.RegularExpressions.Regex.IsMatch(b.S("phone").Trim(), @"^[0-9]{9,12}$") && b.S("receiver").Trim().Length > 0 && (b.S("delivery") == "pickup" || b.S("detail").Trim().Length > 0), "Thiếu thông tin nhận hàng");
            o["customer_id"] = s.User["customer_id"]; o["shipping_address"] = new D("receiver", b.S("receiver")).Add("phone", b.S("phone")).Add("detail", b.S("delivery") == "pickup" ? "Nhận tại cửa hàng" : b.S("detail"));
        }
        o["channel"] = pos ? "pos" : "online"; o["order_code"] = "FS" + Code(); o["order_status"] = pos ? "completed" : "pending"; o["payment_method"] = method;
        o["seller"] = s.User["full_name"];
        if (pos)
        {
            if (draft != null)
            {
                draft["status"] = "completed"; draft["order_id"] = o["_id"]; o["draft_code"] = draft["code"]; s.Save("drafts", draft);
            }
            if (method == "cash") { var cash = b.N("cash", !b.Contains("cash") && draft == null ? o.N("total_amount") : -1); Check(cash >= 0, "Tiền nhận phải là số nguyên không âm"); Check(cash >= o.N("total_amount"), "Chưa nhận đủ tiền"); o["cash"] = cash; o["change"] = cash - o.N("total_amount"); }
            o["completed_at"] = DateTime.UtcNow; s.Ticket(o, "POS");
        }
        s.Pay(o, pos ? "paid" : method == "bank_transfer" ? "transfer_pending" : "unpaid"); return PublicOrder(s, o);
    }
    public static void Pay(this Store s, D o, string status)
    {
        o["payment_status"] = status;
        var p = s.Find("payments", "order_id", o["_id"]) ?? New().Add("order_id", o["_id"]).Add("method", o["payment_method"]).Add("amount", o["total_amount"]);
        p["status"] = status; foreach (var k in new[] { "refund", "due", "pending_refund", "extra_paid", "settlements", "amount" }) if (o.Contains(k)) p[k] = o[k]; p["amount"] = o["total_amount"]; if (status == "paid") p["paid_at"] = DateTime.UtcNow; s.Save("payments", p);
    }
    public static D Transition(this Store s, string id, D b)
    {
        var o = s.Get("orders", Id(id)); var state = o.S("order_status"); var next = b.S("status");
        var owner = s.Role == "CUSTOMER" && o.S("customer_id") == s.User.S("customer_id");
        s.Allow(s.Sales || owner && (next is "cancelled" or "request") || s.Role == "WAREHOUSE" && next == "request");
        var payment = o.S("payment_status"); var before = o.S("order_status");
        if (s.Sales && b.Contains("note")) o["note"] = b.S("note");
        if (next == "paid") { Check(payment is "unpaid" or "transfer_pending" or "failed" && state != "cancelled"); s.Pay(o, "paid"); }
        else if (next == "payment_failed")
        {
            Check(payment is "unpaid" or "transfer_pending" && state != "cancelled" && b.S("reason").Trim() != "", "Cần lý do thất bại");
            s.Pay(o, "failed"); o["payment_failure"] = b.S("reason");
        }
        else if (next is "refund" or "collect") Returns.Settle(s, o, next);
        else if (next == "cancelled")
        {
            Check(state is "pending" or "confirmed" or "processing", "Đơn đã xuất kho");
            Check(b.S("reason").Trim() != "", "Nhập lý do hủy"); o["cancel_reason"] = b["reason"];
            foreach (var t in o.Rows()) s.Move(t["variant_id"], 0, -t.N("quantity"), "release", o["_id"]);
            s.ReleasePromo(o); if (payment == "paid") { o["pending_refund"] = o["total_amount"]; s.Pay(o, "refund_pending"); } else s.Pay(o, "void");
            o["order_status"] = next;
        }
        else if (next == "request") Returns.Request(s, o, b);
        else if (next is "approve" or "reject") Returns.Decide(s, o, b, next == "approve");
        else if (next == "tracking")
        {
            Check(state is "pending" or "confirmed" or "processing" or "shipping" or "delivery_failed");
            Check(o.S("delivery") != "pickup", "Đơn nhận tại cửa hàng không áp dụng vận chuyển");
            if (b.Contains("eta"))
                Check(b["eta"].IsString && (b.S("eta") == "" ||
                    DateOnly.TryParseExact(b.S("eta"), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
                        System.Globalization.DateTimeStyles.None, out _)), "Ngày giao dự kiến không hợp lệ");
            Copy(o, b, "carrier tracking eta");
            if (b.Contains("shipping_fee") && b.N("shipping_fee") != o.N("shipping_fee"))
            {
                Check(payment != "paid" && b.N("shipping_fee", -1) >= o.N("shipping_discount") && b.N("shipping_fee") <= 10000000, "Phí không hợp lệ hoặc đã thanh toán");
                o["total_amount"] = o.N("total_amount") + b.N("shipping_fee") - o.N("shipping_fee"); o["shipping_fee"] = b.N("shipping_fee"); s.Pay(o, payment);
            }
        }
        else
        {
            Check((state, next) is ("pending", "confirmed") or ("confirmed", "processing") or ("processing", "shipping") or ("shipping", "delivered") or ("delivered", "completed") or ("shipping", "delivery_failed") or ("delivery_failed", "shipping") or ("delivery_failed", "returning") or ("returning", "returned_to_stock"), "Sai trình tự trạng thái");
            if (next == "shipping" && state == "processing")
            {
                foreach (var t in o.Rows()) s.Move(t["variant_id"], -t.N("quantity"), -t.N("quantity"), "ship", o["_id"]); s.Ticket(o, "Xuất bán");
            }
            if (next == "delivery_failed") { Check(b.S("reason").Trim() != "", "Cần lý do"); o["failure_reason"] = b["reason"]; }
            if (next == "returned_to_stock")
            {
                foreach (var t in o.Rows()) s.Move(t["variant_id"], t.N("quantity"), 0, "back", o["_id"]);
                if (payment == "paid") { o["pending_refund"] = o["total_amount"]; s.Pay(o, "refund_pending"); } else s.Pay(o, "void");
            }
            if (next == "delivered") o["delivered_at"] = DateTime.UtcNow;
            if (next == "completed") { Check(payment == "paid", "Cần xác nhận thanh toán"); o["completed_at"] = DateTime.UtcNow; }
            o["order_status"] = next;
        }
        o["updated_at"] = DateTime.UtcNow; if (!o.Contains("history")) o["history"] = new A();
        o["history"].AsBsonArray.Add(new D("action", next).Add("from", before).Add("to", o["order_status"]).Add("old_payment", payment).Add("new_payment", o["payment_status"]).Add("reason", b.S("reason")).Add("at", DateTime.UtcNow).Add("by", s.User["full_name"])); return PublicOrder(s, o);
    }
    public static void Redact(D o) { o.Remove("returned_cost"); o.Remove("replacement_cost"); foreach (var t in o.Rows()) t.Remove("cost_price"); }
    static D PublicOrder(Store s, D o)
    {
        s.Save("orders", o);
        if (!s.Manager) Redact(o);
        return o;
    }
    public static D Stock(this Store s, string action, D b)
    {
        s.Allow(s.Warehouse);
        if (action == "receive")
        {
            var p = s.Get("purchase_orders", Id(b.S("id"))); Check(p.S("status") == "pending", "Phiếu đã nhập");
            foreach (var l in p.Rows())
            {
                s.Receive(l, p);
            }
            p["received_at"] = DateTime.UtcNow; p["received_by"] = s.User["_id"]; p["status"] = "received"; return s.Save("purchase_orders", p);
        }
        if (action == "count")
        {
            var x = s.Find("inventory", "variant_id", Id(b.S("variant_id"))); Check(x != null && b.N("actual", -1) is >= 0 and <= 1000000);
            return s.Save("counts", New().Add("code", "KK" + Code()).Add("actor", s.User["full_name"]).Add("variant_id", x!["variant_id"]).Add("actual", b.N("actual")).Add("before", x["quantity"]).Add("stock_revision", x.N("stock_revision")).Add("note", b.S("note")).Add("status", "pending").Add("by", s.User["_id"]));
        }
        s.Allow(s.Manager); var c = s.Get("counts", Id(b.S("id"))); Check(c.S("status") == "pending" && action is "approve" or "reject");
        if (action == "approve") { var stock = s.Find("inventory", "variant_id", c["variant_id"])!; Check(stock.N("quantity") == c.N("before") && stock.N("stock_revision") == c.N("stock_revision"), "Tồn đã thay đổi, cần kiểm lại"); s.Move(c["variant_id"], c.N("actual") - c.N("before"), 0, "adjustment", c["_id"]); }
        c["reviewer"] = s.User["full_name"]; c["reviewed_at"] = DateTime.UtcNow; c["status"] = action; return s.Save("counts", c);
    }
}
