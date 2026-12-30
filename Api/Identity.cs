using BC = BCrypt.Net.BCrypt;
using System.Security.Cryptography;
using System.Net.Mail;

static class Identity
{
    public static D? Lookup(this Store s, string input)
    {
        var login = input.Trim().ToLowerInvariant();
        if (login.Contains('@')) return s.Find("users", "email", login);
        var matches = s.All("users", new D("phone", login));
        Check(matches.Count <= 1, "Số điện thoại dùng chung, hãy sử dụng email"); return matches.FirstOrDefault();
    }
    public static bool Enabled(D u) => u.S("status") == "active" && u.S("role") != "ACCOUNTANT" && (!u.Contains("lock_until") || u["lock_until"].ToUniversalTime() <= DateTime.UtcNow);
    public static void Clear(D u) { u.Remove("lock_until"); u.Remove("failures"); }
    public static void ChangePassword(D u, string password)
    {
        Check(!string.IsNullOrWhiteSpace(password) && password.Length >= 8 && password.Length <= 64 && System.Text.Encoding.UTF8.GetByteCount(password) <= 72, "Mật khẩu từ 8–64 ký tự, tối đa 72 byte");
        u["password_hash"] = BC.HashPassword(password); u["version"] = Code(); Clear(u);
    }
    public static D SignIn(this Store s, string login, string password)
    {
        var u = s.Lookup(login);
        var now = DateTime.UtcNow;
        if (u == null || !Enabled(u) || !BC.Verify(password, u.S("password_hash")))
        {
            var reason = "Sai tài khoản, mật khẩu hoặc tài khoản bị khóa";
            if (u != null && Enabled(u))
            {
                var times = new A(u.GetValue("failures", new A()).AsBsonArray.Where(t => t.ToUniversalTime() > now.AddMinutes(-15))) { now };
                u["failures"] = times;
                if (times.Count >= 5) { u["lock_until"] = now.AddMinutes(15); u["version"] = Code(); reason = "Tài khoản tạm khóa trong 15 phút"; }
                s.Save("users", u);
            }
            s.Log("LOGIN_FAILED", login.Trim() + " · " + reason); s.Session.CommitTransaction();
            throw new BadHttpRequestException(reason, 401);
        }
        if (u.Contains("failures")) { Clear(u); s.Save("users", u); }
        return u;
    }
    public static D Recovery(this Store s, D b)
    {
        const string invalid = "Mã không đúng, đã hết hạn hoặc không còn hiệu lực";
        var request = b.S("action") == "request";
        Check(request || b.S("action") == "reset", "Thao tác không hợp lệ");
        var u = s.Lookup(b.S("login"));
        var response = new D("message", "Kiểm tra Mailpit nếu có email. Với tài khoản chỉ có điện thoại, liên hệ Admin để xác minh.");
        if (u == null || u.S("role") == "ACCOUNTANT" || u.S("status") != "active")
        {
            Check(request, invalid);
            return response;
        }
        var now = DateTime.UtcNow;
        var reset = s.Find("recovery", "_id", u["_id"]);
        if (request)
        {
            if (reset != null && reset["created_at"].ToUniversalTime() > now.AddSeconds(-60)) return response;
            var d = new D("_id", u["_id"]).Add("created_at", now).Add("version", u.S("version"));
            if (u.S("email").EndsWith("@phone.invalid") || u.S("email") == "")
            {
                u["reset_requested"] = now; s.Save("users", u); s.Log("RESET_REQUEST", u.S("phone"));
                s.Save("recovery", d);
            }
            else
            {
                string code;
                do { code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString(); }
                while (reset != null && reset.Contains("otp_hash") && BC.Verify(code, reset.S("otp_hash")));
                d["otp_hash"] = BC.HashPassword(code); d["attempts"] = 0;
                // Claim this challenge before sending, even when the same user submits a phone and email concurrently.
                s.Save("recovery", d);
                using var smtp = new SmtpClient("127.0.0.1", 1025) { Timeout = 5000 };
                try { smtp.Send("no-reply@fashion.local", u.S("email"), "Fashion Shop - Đặt lại mật khẩu", "Mã xác nhận: " + code + ". Hết hạn sau 5 phút. Không cung cấp mã cho người khác."); }
                catch (SmtpException) { throw new BadHttpRequestException("Không gửi được thư. Kiểm tra Mailpit trên localhost."); }
            }
            return response;
        }
        Check(reset != null && reset.Contains("otp_hash") && reset.S("version") == u.S("version") && reset.N("attempts") < 5 && reset["created_at"].ToUniversalTime() > now.AddMinutes(-5), invalid);
        if (b.S("otp").Length != 6 || !BC.Verify(b.S("otp"), reset!.S("otp_hash")))
        {
            reset!["attempts"] = reset.N("attempts") + 1; s.Save("recovery", reset); s.Session.CommitTransaction(); throw new BadHttpRequestException(invalid);
        }
        ChangePassword(u, b.S("password")); s.Save("users", u); s.Remove("recovery", new D("_id", u["_id"])); s.Log("RESET_PASSWORD", u.S("email")); return new D("success", true);
    }
    public static D EditCustomer(this Store s, D b)
    {
        s.Allow(s.Sales); var customer = s.Get("customers", Id(b.S("_id")));
        var u = s.Find("users", "customer_id", customer["_id"]);
        Check(!string.IsNullOrWhiteSpace(b.S("full_name")), "Thiếu tên");
        var phone = b.S("phone").Trim(); Check(System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{9,12}$"), "Điện thoại phải có 9–12 số");
        Check(s.Find("users", "phone", phone) is not D other || u != null && u["_id"] == other["_id"], "Số điện thoại đã sử dụng");
        b["phone"] = phone; Copy(customer, b, "full_name phone address");
        if (u != null) { Copy(u, b, "full_name phone address"); s.Save("users", u); }
        return s.Save("customers", customer);
    }
}
