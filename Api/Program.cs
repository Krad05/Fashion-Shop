using System.IdentityModel.Tokens.Jwt;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using BC = BCrypt.Net.BCrypt;
ThreadPool.GetMinThreads(out var workers, out var io); ThreadPool.SetMinThreads(Math.Max(workers, 96), io);
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(); builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SchemaFilter<ProductExample>();
    c.AddSecurityDefinition("JWT", new OpenApiSecurityScheme { Type = SecuritySchemeType.Http, Scheme = "bearer" });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement { { new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "JWT" } }, Array.Empty<string>() } });
});
builder.Services.AddMemoryCache();
var app = builder.Build();
var revoked = app.Services.GetRequiredService<IMemoryCache>();
var mongo = new MongoClient("mongodb://127.0.0.1:27028/?replicaSet=fashion&serverSelectionTimeoutMS=4000");
var testing = Environment.GetEnvironmentVariable("FASHION_TEST") == "1"; var db = mongo.GetDatabase(Snapshots.Database);
var key = new SymmetricSecurityKey(System.Security.Cryptography.RandomNumberGenerator.GetBytes(64));
var jwt = new JwtSecurityTokenHandler();
app.UseCors(p => p.WithOrigins("http://localhost:3000", "http://127.0.0.1:3000").AllowAnyHeader().AllowAnyMethod());
if (testing)
{
    Directory.CreateDirectory(ProductImage.Folder);
    app.UseStaticFiles(new StaticFileOptions {
        FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(ProductImage.Folder),
        RequestPath = "/uploads"
    });
}
else app.UseStaticFiles();
app.UseSwagger(); app.UseSwaggerUI();
app.Use(async (ctx, next) =>
{
    try
    {
        if (!ctx.Request.Path.StartsWithSegments("/api")) { await next(); return; }
        using var session = mongo.StartSession(); var s = new Store(db, session);
        var token = ctx.Request.Headers.Authorization.ToString();
        if (!ctx.Request.Path.Equals("/api/login") && token.StartsWith("Bearer "))
        {
            try
            {
                var principal = jwt.ValidateToken(token[7..], new TokenValidationParameters { IssuerSigningKey = key, ValidateIssuer = false, ValidateAudience = false, ValidateLifetime = true, ValidateIssuerSigningKey = true }, out var validated);
                var sessionId = validated.Id;
                Check(!string.IsNullOrEmpty(sessionId) && !revoked.TryGetValue("logout:" + sessionId, out _), "Phiên đã kết thúc", 401);
                ctx.Items["sessionId"] = sessionId;
                ctx.Items["sessionEnd"] = validated.ValidTo.AddMinutes(6);
                var u = s.Get("users", Id(principal.FindFirst("uid")!.Value)); if (Identity.Enabled(u) && u.S("version") == principal.FindFirst("ver")?.Value) s.User = u;
            }
            catch (Exception) { throw new BadHttpRequestException("Hãy đăng nhập lại", 401); }
            Check(s.Role != "", "Phiên đăng nhập hết hạn", 401);
        }
        ctx.Items["store"] = s;
        if (ctx.Request.Method != "GET") session.StartTransaction();
        await next();
    }
    catch (Exception e) when (!ctx.Response.HasStarted)
    {
        ctx.Response.StatusCode = e is BadHttpRequestException bad ? bad.StatusCode : e is MongoException ? 409 : 400;
        if (ctx.Response.StatusCode == 403 && ctx.Items["store"] is Store failed)
            db.GetCollection<D>("audit_logs").InsertOne(New().Add("action", "DENIED").Add("email", failed.User.S("email", "guest")).Add("description", ctx.Request.Method + " " + ctx.Request.Path));
        if (e is not BadHttpRequestException) Console.WriteLine(e);
        await ctx.Response.WriteAsJsonAsync(new { message = e is BadHttpRequestException ? e.Message : e is MongoException ? "Dữ liệu trùng hoặc xung đột, vui lòng thử lại" : "Kiểm tra lại dữ liệu gửi lên" });
    }
});
Store St(HttpContext h) => (Store)h.Items["store"]!;
IResult Done(HttpContext h, BsonValue data)
{
    var s = St(h); if (h.Request.Method != "GET")
    {
        if (s.Role != "") s.Log(h.Request.Method, h.Request.Path.ToString() + " " + (data is D doc ? doc.S("_id") : ""));
        s.Session.CommitTransaction();
    }
    return Results.Json(Plain(data));
}
var api = app.MapGroup("/api");
// Keep email and phone attempts for the same account in one lane.
var loginLanes = Enumerable.Range(0, 512).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
api.MapPost("/login", async (HttpContext h, Login input) =>
{
    Check(!string.IsNullOrWhiteSpace(input.Email) && !string.IsNullOrWhiteSpace(input.Password), "Nhập email hoặc số điện thoại và mật khẩu");
    var login = input.Email.Trim().ToLowerInvariant();
    var keyField = login.Contains('@') ? "email" : "phone";
    var account = await db.GetCollection<D>("users").Find(new D(keyField, login))
        .Project(new D("_id", 1)).FirstOrDefaultAsync(h.RequestAborted);
    var lane = loginLanes[(uint)(account?.S("_id") ?? login).GetHashCode() % loginLanes.Length];
    await lane.WaitAsync(h.RequestAborted);
    try
    {
        var s = St(h);
        var u = s.SignIn(login, input.Password);
        s.User = u;
        var token = new JwtSecurityToken(claims: [new("uid", u.S("_id")), new("ver", u.S("version")), new("jti", Guid.NewGuid().ToString("N"))], expires: DateTime.UtcNow.AddHours(8), signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return Done(h, new D("token", jwt.WriteToken(token)).Add("user", u));
    }
    finally { lane.Release(); }
});
api.MapPost("/logout", (HttpContext h) =>
{
    Check(h.Items["sessionId"] is string, "Chưa đăng nhập", 401);
    // Signing keys are also process-local. Restarting the API invalidates all JWTs.
    revoked.Set("logout:" + h.Items["sessionId"], true, new DateTimeOffset((DateTime)h.Items["sessionEnd"]!));
    return Done(h, new D("success", true));
});
// Serialize duplicate submissions until the first recovery transaction commits.
var recoveryLanes = Enumerable.Range(0, 128).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
api.MapPost("/recovery", async (HttpContext h, JsonElement b) =>
{
    var body = Body(b);
    var login = body.S("login").Trim().ToLowerInvariant();
    Check(login.Length > 0, "Nhập email hoặc số điện thoại");
    var lane = recoveryLanes[(uint)login.GetHashCode() % recoveryLanes.Length];
    await lane.WaitAsync(h.RequestAborted);
    try { return Done(h, St(h).Recovery(body)); }
    finally { lane.Release(); }
});
api.MapPost("/drafts", (HttpContext h, JsonElement b) => Done(h, St(h).Draft(Body(b))));
api.MapPost("/issues", (HttpContext h, JsonElement b) => Done(h, St(h).Issue(Body(b))));
var registrationLanes = Enumerable.Range(0, 128).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
api.MapPost("/register", async (HttpContext h, JsonElement input) =>
{
    var body = Body(input);
    var phone = body.S("phone").Trim();
    var identifier = phone == "" ? body.S("email").Trim().ToLowerInvariant() : phone;
    var lane = registrationLanes[(uint)identifier.GetHashCode() % registrationLanes.Length];
    await lane.WaitAsync(h.RequestAborted);
    try { return Done(h, Account(St(h), body, true)); }
    finally { lane.Release(); }
});
api.MapPut("/profile", (HttpContext h, JsonElement input) =>
{
    var s = St(h); s.Allow(s.Role != ""); var b = Body(input); Copy(s.User, b, "full_name phone address"); Check(!string.IsNullOrWhiteSpace(s.User.S("full_name")), "Vui lòng nhập họ tên"); CheckPhone(s, s.User);
    Check(!s.User.S("email").EndsWith("@phone.invalid") || s.User.S("phone") != "", "Cần số điện thoại để đăng nhập");
    if (s.Role == "CUSTOMER") { var c = s.Get("customers", s.User["customer_id"]); Copy(c, b, "full_name phone address"); s.Save("customers", c); }
    return Done(h, s.Save("users", s.User));
});
api.MapGet("/products", (HttpContext h, [AsParameters] ProductQuery query) => Done(h, query.List(St(h))));
api.MapGet("/products/{id}", (HttpContext h, string id) =>
{
    var a = St(h).Products(id); Check(a.Count > 0, "Không tìm thấy sản phẩm", 404); return Done(h, a[0]);
});
api.MapPost("/products", (HttpContext h, ProductInput input) => Done(h, St(h).Product(input.Data())));
api.MapPut("/products/{id}", (HttpContext h, string id, ProductInput input) => Done(h, St(h).Product(input.Data(), id)));
api.MapDelete("/products/{id}", (HttpContext h, string id) => Done(h, St(h).Delete(id)));
api.MapPost("/products/upload", async (HttpContext h, IFormFile file) =>
{
    St(h).Allow(St(h).Manager);
    var url = await ProductImage.Upload(file, h.RequestAborted);
    return Done(h, new D("url", url));
}).DisableAntiforgery();
var lanes = Enumerable.Range(0, 512).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
api.MapPost("/orders", async (HttpContext h, JsonElement b) =>
{
    var body = Body(b);
    var keys = body.Rows().Select(t => t.S("variant_id").ToLowerInvariant()).ToList();
    if (body.S("promotion_code") != "") keys.Add(body.S("promotion_code").ToUpperInvariant());
    if (body.S("quote_id") != "") keys.Add(body.S("quote_id").ToLowerInvariant());
    var acquired = new List<SemaphoreSlim>();
    try
    {
        foreach (var index in keys.Select(x => (x.GetHashCode() & int.MaxValue) % lanes.Length).Distinct().Order())
        {
            await lanes[index].WaitAsync(h.RequestAborted); acquired.Add(lanes[index]);
        }
        return Done(h, St(h).Order(body));
    }
    finally { foreach (var lane in acquired) lane.Release(); }
});
api.MapPost("/quote", (HttpContext h, JsonElement b) => Done(h, St(h).Order(Body(b), true)));
api.MapPut("/orders/{id}", (HttpContext h, string id, JsonElement b) => Done(h, St(h).Transition(id, Body(b))));
api.MapPost("/purchases", (HttpContext h, JsonElement b) => Done(h, St(h).Order(Body(b), purchase: true)));
api.MapPost("/stock/{action}", (HttpContext h, string action, JsonElement b) => Done(h, St(h).Stock(action, Body(b))));
api.MapGet("/state", (HttpContext h) =>
{
    var s = St(h); var d = new D("user", s.User).Add("settings", s.Config()).Add("products", s.Products());
    void Include(string names) { foreach (var n in names.Split(' ')) d[n] = new A(s.All(n)); }
    Include("categories brands");
    if (!s.Warehouse && !s.Sales)
        foreach (var name in new[] { "categories", "brands" })
            d[name] = new A(d.Rows(name).Where(x => x.S("status", "active") == "active"));
    if (s.Sales) Include("promotions");
    else
    {
        var now = DateTime.UtcNow;
        d["promotions"] = new A(s.All("promotions", new D("status", "active")
            .Add("channel", new D("$ne", "pos")).Add("starts_at", new D("$lte", now))
            .Add("ends_at", new D("$gt", now))).Where(x => x.N("used_count") < x.N("usage_limit")));
    }
    if (s.Role == "CUSTOMER") d["orders"] = new A(s.All("orders", new D("customer_id", s.User["customer_id"])));
    if (s.Sales)
    {
        Include("orders customers");
        d["drafts"] = new A(s.All("drafts", new D("created_by", s.User["_id"]).Add("status", new D("$in", new A { "draft", "failed" }))));
    }
    if (s.Warehouse) Include("suppliers purchase_orders counts issues");
    if (s.Warehouse || s.Sales) Include("stock_movements");
    if (s.Role == "SALES")
    {
        // A stock card references a document by code without granting access to its lines.
        var codes = new Dictionary<BsonValue, string>();
        foreach (var name in new[] { "issues", "purchase_orders", "counts" })
            foreach (var row in s.All(name))
                codes[row["_id"]] = row.S("code", row.S("purchase_order_code", row.S("issue_code")));
        foreach (var movement in d.Rows("stock_movements"))
            if (codes.TryGetValue(movement.GetValue("reference_id", BsonNull.Value), out var code) && code != "")
                movement["reference_code"] = code;
    }
    if (s.Role == "WAREHOUSE") Include("orders");
    if (s.Role == "ADMIN") Include("audit_logs users");
    if (!s.Manager && d.Contains("orders")) foreach (var o in d.Rows("orders")) Business.Redact(o);
    return Done(h, d);
});
api.MapPost("/manage/{collection}", (HttpContext h, string collection, JsonElement input) =>
{
    var s = St(h); var b = Body(input);
    if (collection == "customers") return Done(h, s.EditCustomer(b));
    if (collection == "users") { s.Allow(s.Role == "ADMIN"); return Done(h, Account(s, b, false)); }
    if (collection == "settings") { s.Allow(s.Role == "ADMIN"); var cfg = s.Config(); Check(b.N("fee", -1) is >= 0 and <= 10000000); cfg["fee"] = b.N("fee"); if (b.Contains("bank")) cfg["bank"] = b.S("bank"); return Done(h, s.Save(collection, cfg)); }
    s.Allow(collection == "suppliers" ? s.Warehouse : s.Manager && collection is "categories" or "brands" or "promotions");
    var x = b.S("_id") == "" ? New().Add("code", Code()).Add("status", "active") : s.Get(collection, Id(b.S("_id")));
    Copy(x, b, "name status phone contact_name email note"); Check(x.S("status") is "active" or "hidden" || (collection == "promotions" && x.S("status") == "expired"), "Chọn trạng thái"); Check(x.S("name").Trim() != "", "Thiếu tên");
    if (collection == "suppliers" && b.Contains("detail")) x["address"] = new D("detail", b.S("detail"));
    if (collection == "promotions")
    {
        var code = b.S("code").Trim().ToUpperInvariant(); Check(code != "" && (s.Find(collection, "code", code) is not D other || other["_id"] == x["_id"]), "Mã trống hoặc trùng");
        if (!b.Contains("_id")) Check(code != "WELCOME10" || x.S("code") == "WELCOME10", "Mã đã dùng");
        Copy(x, b, "scope target channel audience");
        Check(x.S("scope", "all") is "all" or "product" or "category" or "brand");
        Check(x.S("audience", "all") is "all" or "new", "Đối tượng khách hàng không hợp lệ");
        if (x.S("scope", "all") != "all")
        {
            var table = x.S("scope") switch { "product" => "products", "category" => "categories", _ => "brands" };
            Check(ObjectId.TryParse(x.S("target"), out var target) && s.Find(table, "_id", target) != null, "Chọn đối tượng giảm");
            x["target"] = target.ToString();
        }
        Check(x.S("channel", "all") is "all" or "online" or "pos");
        Check(b.N("per_customer") >= 0); x["per_customer"] = b.N("per_customer", x.N("per_customer"));
        x["code"] = code; x["type"] = b.S("type"); x["used_count"] = x.N("used_count");
        foreach (var k in new[] { "value", "min_order_value", "max_discount", "usage_limit" }) { Check(b.N(k, -1) is >= 0 and <= 1000000000); x[k] = b.N(k); }
        Check(x.S("type") is "percentage" or "fixed_amount" or "shipping" && x.N("max_discount") > 0 && x.N("usage_limit") >= Math.Max(1, x.N("used_count")) && x.N("value") > 0 && (x.S("type") != "percentage" || x.N("value") <= 100), "Kiểm tra loại mã, giá trị, mức giảm tối đa và giới hạn lượt dùng");
        DateTime LocalDate(string k)
        {
            Check(DateTime.TryParseExact(b.S(k), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var date), "Ngày khuyến mãi không hợp lệ");
            return DateTime.SpecifyKind(date.AddHours(-7), DateTimeKind.Utc);
        }
        x["starts_at"] = LocalDate("starts_at"); x["ends_at"] = LocalDate("ends_at").AddDays(1).AddMilliseconds(-1); Check(x["starts_at"] < x["ends_at"], "Ngày kết thúc phải từ ngày bắt đầu");
    }
    return Done(h, s.Save(collection, x));
});
api.MapGet("/backups", (HttpContext h) => { St(h).Allow(St(h).Role == "ADMIN"); return Done(h, Snapshots.List()); });
api.MapPost("/backups", (HttpContext h, JsonElement input) =>
{
    var s = St(h); s.Allow(s.Role == "ADMIN"); var b = Body(input); Check(b.S("action") is "manual" or "restore", "Thao tác sao lưu không hợp lệ"); bool restore = b.S("action") == "restore";
    Check(!restore || b.S("confirm") == "KHOI PHUC", "Xác nhận không đúng");
    s.Log(restore ? "RESTORE" : "BACKUP", b.S("name")); s.Session.CommitTransaction();
    Snapshots.Execute(restore ? "restore" : "manual", b.S("name")).GetAwaiter().GetResult();
    if (restore) { db = mongo.GetDatabase(Snapshots.Database); key = new SymmetricSecurityKey(System.Security.Cryptography.RandomNumberGenerator.GetBytes(64)); db.GetCollection<D>("audit_logs").InsertOne(New().Add("action", "RESTORE").Add("description", b.S("name")).Add("email", s.User.S("email"))); }
    return Results.Json(Plain(Snapshots.List()));
});
app.Lifetime.ApplicationStarted.Register(() => { _ = Snapshots.Schedule(app.Lifetime.ApplicationStopping); });
app.Run(testing ? "http://127.0.0.1:5089" : "http://127.0.0.1:5088");

D Account(Store s, D b, bool register)
{
    var fresh = register || b.S("_id") == "";
    var u = fresh ? New().Add("status", "active") : s.Get("users", Id(b.S("_id")));
    var previous = u.S("role"); var was = u.S("status");
    var role = register ? "CUSTOMER" : b.S("role", u.S("role")); var r = s.Find("roles", "code", role); Check(r != null && role != "ACCOUNTANT", "Vai trò không còn sử dụng");
    if (!fresh) Check(u["_id"] != s.User["_id"] && (role == "CUSTOMER") == (u.S("role") == "CUSTOMER"), "Không thể đổi nhóm tài khoản hoặc tự khóa");
    u["role"] = role; u["role_id"] = r!["_id"]; u["version"] = Code();
    Copy(u, b, "full_name phone"); if (!register) Copy(u, b, "status"); Check(u.S("status") is "active" or "locked", "Chọn trạng thái tài khoản");
    u["email"] = b.S("email", u.S("email")).Trim().ToLowerInvariant();
    u["phone"] = u.S("phone").Trim();
    u["full_name"] = u.S("full_name").Trim();
    if (register) Check(u.S("email") != "" || u.S("phone") != "", "Nhập email hoặc số điện thoại");
    if (fresh || b.Contains("password")) Check(b.GetValue("password", BsonNull.Value).IsString, "Cần mật khẩu dạng văn bản");
    if (register && u.S("email") == "" && u.S("phone") != "") u["email"] = u["_id"].ToString() + "@phone.invalid";
    else if (!(!fresh && u.S("email").EndsWith("@phone.invalid"))) Check(System.Net.Mail.MailAddress.TryCreate(u.S("email"), out var mail) && mail.Address == u.S("email") && mail.Host.Contains('.') && !mail.Host.EndsWith(".invalid"), "Email không hợp lệ");
    Check(u.S("full_name").Trim() != "", "Thiếu họ tên");
    CheckPhone(s, u);
    Check(!u.S("email").EndsWith("@phone.invalid") || u.S("phone") != "", "Cần số điện thoại để đăng nhập");
    if (fresh || s.Find("users", "_id", u["_id"])?.S("email") != u.S("email"))
        Check(s.Find("users", "email", u["email"]) == null, "Email đã sử dụng");
    if (fresh || b.S("password") != "") { Identity.ChangePassword(u, b.S("password")); u.Remove("reset_requested"); if (!fresh) s.Log("PASSWORD_RESET", u.S("email")); }
    if (!fresh && b.S("unlock") == "yes") { Identity.Clear(u); s.Log("UNLOCK_TEMP", u.S("email")); }
    if (!register)
    {
        if (fresh) s.Log("CREATE_USER", u.S("email") + " " + role);
        if (!fresh && previous != role) s.Log("ROLE", u.S("email") + " " + previous + " → " + role);
        if (!fresh && was != u.S("status")) s.Log(was == "locked" ? "UNLOCK" : "LOCK", u.S("email"));
    }
    if (role == "CUSTOMER")
    {
        var c = fresh ? New().Add("customer_code", "KH" + Code()) : s.Get("customers", u["customer_id"]); Copy(c, u, "full_name phone email status"); u["customer_id"] = s.Save("customers", c)["_id"];
    }
    return s.Save("users", u);
}
void CheckPhone(Store s, D u)
{
    var phone = u.S("phone").Trim(); u["phone"] = phone; if (phone == "") return;
    Check(System.Text.RegularExpressions.Regex.IsMatch(phone, @"^[0-9]{9,12}$"), "Số điện thoại không hợp lệ");
    if (s.Find("users", "_id", u["_id"])?.S("phone") != phone) Check(s.Find("users", "phone", phone) == null, "Số điện thoại đã sử dụng");
    u["phone"] = phone;
}
record Login(string Email, string Password);
record ProductInput(string? Name, long? Price, string[]? Images, string? Description, string? Material, string? Gender, string? Category_id, string? Brand_id, string? Status, string? Care, JsonElement[]? Variants)
{
    public D Data() => Body(JsonSerializer.SerializeToElement(this, new JsonSerializerOptions(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull }));
}





