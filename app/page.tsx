"use client";
import { useState, useEffect } from "react";
import {
  Search,
  UserRound,
  ShoppingBag,
  Heart,
  ArrowRight,
  ArrowLeft,
  SlidersHorizontal,
  Plus,
  Minus,
  Trash2,
  Menu,
  Truck,
  ChevronDown,
} from "lucide-react";
import {
  api,
  Row,
  Field,
  Modal,
  Orders,
  Photo,
  unique,
  str,
  money,
  opts,
} from "./shared";
import Admin from "./admin";
const slides = [
  [
    "BỘ SƯU TẬP MỚI",
    "Urban Ease",
    "Phong cách tự do, chất riêng mỗi ngày.",
    "",
  ],
  ["UNISEX STUDIO", "Layer Up", "Những lớp áo cho ngày xuống phố.", "Áo khoác"],
  [
    "EVERYDAY BASICS",
    "Daily Tees",
    "Tối giản, thoải mái và dễ phối.",
    "Áo thun",
  ],
];
const empty: Row = {
  products: [],
  categories: [],
  brands: [],
  promotions: [],
  user: {},
};
export default function Page() {
  const [recovering, setRecovering] = useState(false);
  const [cooldown, setCooldown] = useState({ login: "", until: 0 });
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!cooldown.until) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((cooldown.until - Date.now()) / 1000),
      );
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldown]);
  const [data, D] = useState<Row>(empty),
    [modal, M] = useState(""),
    [toast, T] = useState(""),
    [admin, A] = useState(false),
    [slide, S] = useState(0),
    [filter, F] = useState<Row>({}),
    [form, B] = useState<Row>({}),
    [p, P] = useState<Row>({}),
    [variant, V] = useState<Row>({}),
    [cart, C] = useState<Row[]>([]),
    [saved, H] = useState<string[]>([]),
    [quote, Q] = useState<Row>({}),
    [index, I] = useState(0),
    [busy, L] = useState(false);
  const recoveryLogin = String(form.login || "")
    .trim()
    .toLowerCase();
  const waitSeconds = recoveryLogin === cooldown.login ? seconds : 0;
  const u = data.user,
    staff = u.role && u.role !== "CUSTOMER",
    products: Row[] = data.products.filter(
      (p: Row) =>
        p.status === "active" &&
        !data.categories.some(
          (c: Row) => c._id === p.category_id && c.status !== "active",
        ),
    );
  async function refresh() {
    const token = localStorage.token;
    let result = await api("state");
    if (token !== localStorage.token)
      throw Error("Phiên đăng nhập đã thay đổi");
    D(result);
    return result;
  }
  const storageKey = (key: string, user: Row) =>
    user._id ? key + ":" + user._id : key;
  function loadBasket(user: Row, mergeGuest = false) {
    function read(key: string, owner: Row) {
      try {
        const a = JSON.parse(
          localStorage.getItem(storageKey(key, owner)) || "[]",
        );
        return Array.isArray(a) ? a : [];
      } catch {
        return [];
      }
    }
    let items = read("cart", user).filter(
      (t) => t?.variant_id && Number.isInteger(t.quantity) && t.quantity > 0,
    );
    let likes = read("saved", user);
    if (mergeGuest && user.role === "CUSTOMER") {
      for (const t of read("cart", {})) {
        if (!t?.variant_id || !Number.isInteger(t.quantity) || t.quantity < 1)
          continue;
        const line = items.find((x) => x.variant_id === t.variant_id);
        if (line) line.quantity += t.quantity;
        else items.push(t);
      }
      likes = unique([...likes, ...read("saved", {})]);
      localStorage.setItem(storageKey("cart", user), JSON.stringify(items));
      localStorage.setItem(storageKey("saved", user), JSON.stringify(likes));
      localStorage.removeItem("cart");
      localStorage.removeItem("saved");
    }
    C(items);
    H(likes);
    Q({});
    return items.length;
  }
  useEffect(() => {
    let active = true;
    const init = async () => {
      const d = await api("state").catch(() => api("state"));
      if (!active) return;
      D(d);
      A(!!d.user.role && d.user.role !== "CUSTOMER");
      loadBasket(d.user);
    };
    init().catch(() => T("Không kết nối được API"));
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") M("");
    };
    const syncSession = (e: StorageEvent) => {
      if (e.key === "token" || e.key === null) window.location.reload();
    };
    window.addEventListener("storage", syncSession);
    window.addEventListener("keydown", esc);
    return () => {
      active = false;
      window.removeEventListener("storage", syncSession);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    let t = setTimeout(() => T(""), 3800);
    return () => clearTimeout(t);
  }, [toast]);
  function logout() {
    const revoke = localStorage.token ? api("logout", {}) : null;
    delete localStorage.token;
    revoke?.catch(() =>
      T(
        "Đã thoát trên máy này, không xác nhận được thu hồi phiên với máy chủ.",
      ),
    );
    D(empty);
    M("");
    A(false);
    B({});
    loadBasket({});
    F({});
    refresh().catch(() => T("Không kết nối được API"));
  }
  async function run(path: string, body?: any, method?: string) {
    if (busy) return;
    L(true);
    try {
      let r = await api(path, body, method);
      if (r.token) localStorage.token = r.token;
      if (path !== "quote") {
        let d;
        try {
          d = await refresh();
        } catch (error) {
          if (path === "login" || !localStorage.token) throw error;
          T("Đã lưu, nhưng chưa tải lại được dữ liệu. Hãy làm mới trang.");
          return r;
        }
        if (path === "login") {
          A(d.user.role !== "CUSTOMER");
          B({});
          loadBasket(d.user, true);
        }
        T(
          path === "login"
            ? "Đăng nhập thành công"
            : path === "register"
              ? "Đăng ký thành công, hãy đăng nhập"
              : r.order_code
                ? "Đơn " + r.order_code + " · Đã lưu"
                : "Đã lưu thay đổi",
        );
      }
      return r;
    } catch (e: any) {
      if (path === "orders" || path === "quote") {
        Q({});
        if (u.role === "CUSTOMER" && localStorage.token)
          await refresh().catch(() => {});
      }
      T(e.message);
      if (!localStorage.token && u.role) logout();
    } finally {
      L(false);
    }
  }
  const lines: Row[] = cart.map((t) => {
    let p = products.find((p) => p._id === t.product_id),
      v = p?.variants.find((v: Row) => v._id === t.variant_id);
    return { ...t, p, v };
  });
  function change(items: Row[]) {
    C(items);
    localStorage.setItem(storageKey("cart", u), JSON.stringify(items));
    Q({});
  }
  function add(v: Row, qty: number) {
    let items = cart.filter((t) => t.variant_id !== v._id);
    const previous = cart.find((t) => t.variant_id === v._id)?.quantity || 0;
    if (qty > v.available && qty >= previous) {
      T("Vượt tồn khả dụng");
      return false;
    }
    if (qty > 0)
      items.push({
        variant_id: v._id,
        quantity: qty,
        product_id: v.product_id,
      });
    change(items);
    return true;
  }
  function browse(f: Row = {}) {
    M("");
    F(f);
    setTimeout(
      () =>
        document
          .getElementById("catalog")
          ?.scrollIntoView({ behavior: "smooth" }),
      30,
    );
  }
  function detail(product: Row) {
    P(product);
    const matching = product.variants.filter((v: Row) =>
      matchesVariant(product, v),
    );
    V(
      matching.find((v: Row) => v.available > 0) ||
        matching[0] ||
        product.variants[0],
    );
    I(0);
    M("detail");
  }
  function login() {
    B({});
    M("login");
  }
  const field = (
    label: string,
    k: string,
    type = "text",
    options?: Row,
    required = false,
  ) => (
    <Field
      {...{
        label,
        k,
        type,
        options,
        required,
        d: form,
        set: (v: Row) => {
          B(v);
          Q({});
        },
      }}
    />
  );
  const active = (rows: Row[]) => rows.filter((x) => x.status === "active");
  const cats = active(data.categories),
    vs = products.flatMap((x) => x.variants);
  function matchesVariant(p: Row, v: Row) {
    const query = str(filter.q).trim();
    return (
      (!filter.size || v.size === filter.size) &&
      (!filter.color || v.color === filter.color) &&
      v.selling_price >= (filter.min || 0) &&
      v.selling_price <=
        (filter.max === "" ? Infinity : (filter.max ?? Infinity)) &&
      [p.name, p.product_code, v.sku, v.barcode].some((value) =>
        str(value).includes(query),
      )
    );
  }
  const filtered: Row[] = products.flatMap((x) => {
    const cat = cats.find((c) => c._id === x.category_id)?.name || x.name;
    const group = /^Quần/i.test(cat)
      ? "Quần"
      : /^Phụ kiện/i.test(cat)
        ? "Phụ kiện"
        : "Áo";
    if (
      (filter.fav && !saved.includes(x._id)) ||
      (filter.group && filter.group !== group) ||
      (filter.cat && x.category_id !== filter.cat) ||
      (filter.brand && x.brand_id !== filter.brand) ||
      (filter.gender && x.gender !== filter.gender)
    )
      return [];
    const matches = x.variants.filter((v: Row) => matchesVariant(x, v));
    return matches.length
      ? [{ ...x, price: Math.min(...matches.map((v: Row) => v.selling_price)) }]
      : [];
  });
  if (filter.sort)
    filtered.sort((a, b) =>
      filter.sort === "new"
        ? Date.parse(b.created_at) - Date.parse(a.created_at)
        : (a.price - b.price) * (filter.sort === "asc" ? 1 : -1),
    );
  const promo = active(data.promotions).find(
    (m) =>
      m.type === "shipping" &&
      m.channel !== "pos" &&
      Date.parse(m.ends_at) > Date.now() &&
      Date.parse(m.starts_at) <= Date.now() &&
      m.used_count < m.usage_limit,
  );
  const [tag, title, desc, group] = slides[slide];
  const payload = { ...form, items: cart };
  return (
    <>
      {toast && <div className="toast">{toast}</div>}
      {staff && admin ? (
        <Admin {...{ data, run, logout, notify: T, shop: () => A(false) }} />
      ) : (
        <>
          <div className="promo">
            <Truck size={15} />{" "}
            {promo ? (
              <>
                Giảm {money(promo.value)} phí giao cho đơn từ{" "}
                {money(promo.min_order_value)} <b>{promo.code}</b>
              </>
            ) : (
              "Fashion Shop • Nhận hàng tại cửa hàng miễn phí"
            )}
          </div>
          <header>
            <button className="mobile" onClick={() => M("menu")}>
              <Menu />
            </button>
            <button
              className="logo"
              onClick={() => {
                F({});
                S(0);
                window.scrollTo(0, 0);
              }}
            >
              FASHION<span>SHOP</span>
            </button>
            <nav>
              <button
                className="active"
                onClick={() => {
                  F({});
                  window.scrollTo(0, 0);
                }}
              >
                Trang chủ
              </button>
              <button onClick={() => browse({ sort: "new" })}>Hàng mới</button>
              <button onClick={() => M("menu")}>
                Sản phẩm <ChevronDown size={14} />
              </button>
              <button onClick={() => browse({ group: "Phụ kiện" })}>
                Phụ kiện
              </button>
              <button onClick={() => M("promo")}>Ưu đãi</button>
            </nav>
            <div className="icons">
              <button
                title="Tìm kiếm"
                onClick={() => {
                  browse();
                  setTimeout(
                    () => document.getElementById("search")?.focus(),
                    150,
                  );
                }}
              >
                <Search />
              </button>
              <button
                title="Tài khoản"
                onClick={() =>
                  staff ? A(true) : u.role ? (B(u), M("profile")) : login()
                }
              >
                <UserRound />
              </button>
              <button title="Yêu thích" onClick={() => browse({ fav: true })}>
                <Heart />
              </button>
              <button title="Giỏ hàng" onClick={() => M("cart")}>
                <ShoppingBag />
                <sup>{cart.reduce((n, t) => n + t.quantity, 0)}</sup>
              </button>
            </div>
          </header>
          <section className={"hero s" + slide}>
            <div className="copy">
              <div className="eyebrow">
                <i />
                {tag}
              </div>
              <h1>{title}</h1>
              <p>{desc}</p>
              <button
                className="btn"
                onClick={() =>
                  browse(
                    group === "Áo khoác" || group === "Áo thun"
                      ? { cat: cats.find((c) => c.name === group)?._id }
                      : group
                        ? { group }
                        : { sort: "new" },
                  )
                }
              >
                Khám phá ngay <ArrowRight size={19} />
              </button>
            </div>
            <div className="pager">
              0{slide + 1}
              <div>
                {slides.map((_, i) => (
                  <button
                    aria-label={"Trang " + (i + 1)}
                    key={i}
                    onClick={() => S(i)}
                    className={i === slide ? "on" : ""}
                  />
                ))}
              </div>
              03
            </div>
            <div className="arrows">
              {[ArrowLeft, ArrowRight].map((Icon, i) => (
                <button
                  aria-label={i ? "Tiếp" : "Trước"}
                  key={i}
                  onClick={() => S((slide + (i ? 1 : 2)) % 3)}
                >
                  <Icon size={20} />
                </button>
              ))}
            </div>
          </section>
          <main id="catalog">
            <div className="between row wrap">
              <h2>
                {filter.fav
                  ? "Yêu thích"
                  : filter.sort === "new"
                    ? "Hàng mới về"
                    : "Sản phẩm nổi bật"}
              </h2>
              <div className="row tabs">
                {["Tất cả", "Áo", "Quần", "Phụ kiện"].map((g, i) => (
                  <button
                    key={g}
                    className={
                      (filter.group || "Tất cả") === g ? "selected" : ""
                    }
                    onClick={() => F(i ? { ...filter, cat: "", group: g } : {})}
                  >
                    {g}
                  </button>
                ))}
                <button onClick={() => M("filter")}>
                  <SlidersHorizontal size={16} />
                  Bộ lọc
                </button>
              </div>
            </div>
            <div className="searchline">
              <Search size={17} />
              <input
                id="search"
                placeholder="Tìm theo tên, mã sản phẩm hoặc SKU"
                value={filter.q || ""}
                onChange={(e) => F({ ...filter, q: e.target.value })}
              />
              <select
                value={filter.sort || ""}
                onChange={(e) => F({ ...filter, sort: e.target.value })}
              >
                <option value="">Đề xuất</option>
                <option value="new">Mới nhất</option>
                <option value="asc">Giá tăng dần</option>
                <option value="desc">Giá giảm dần</option>
              </select>
            </div>
            <div className="cards">
              {filtered.map((x) => (
                <article key={x._id}>
                  <button className="w-full" onClick={() => detail(x)}>
                    <Photo p={x} />
                  </button>
                  <button
                    className="heart"
                    aria-label="Yêu thích"
                    onClick={() => {
                      let a = saved.includes(x._id)
                        ? saved.filter((k) => k !== x._id)
                        : [...saved, x._id];
                      H(a);
                      localStorage.setItem(
                        storageKey("saved", u),
                        JSON.stringify(a),
                      );
                    }}
                  >
                    <Heart
                      size={18}
                      fill={saved.includes(x._id) ? "#111" : "none"}
                    />
                  </button>
                  <div className="row between">
                    <button onClick={() => detail(x)}>{x.name}</button>
                    <button title="Chọn biến thể" onClick={() => detail(x)}>
                      <Plus size={19} />
                    </button>
                  </div>
                  <strong>{money(x.price)}</strong>
                </article>
              ))}
            </div>
            {!filtered.length && (
              <p>
                Không có sản phẩm phù hợp.{" "}
                <button onClick={() => F({})}>Xem tất cả</button>
              </p>
            )}
          </main>
          <footer className="shop-footer">
            <div className="foot-links">
              <div className="foot-intro">
                <div className="foot-label">
                  <svg width="29" height="29" viewBox="0 0 32 32" aria-hidden="true">
                    {[0, 45, 90, 135].map(angle => (
                      <path key={angle} d="M16 0v32" stroke="currentColor" strokeWidth="5" transform={`rotate(${angle} 16 16)`} />
                    ))}
                  </svg>
                  UNISEX STUDIO
                </div>
                <p>Your Style.<br />Your Rules.</p>
                <button className="foot-cta" onClick={() => browse({ sort: "new" })}>
                  Khám phá hàng mới <ArrowRight size={18} />
                </button>
              </div>
              <nav aria-label="Danh mục cuối trang">
                <h2>Mua sắm</h2>
                <button aria-label="Xem tất cả sản phẩm" onClick={() => browse()}>Tất cả sản phẩm</button>
                {["Áo", "Quần", "Phụ kiện"].map(group => (
                  <button key={group} aria-label={`Xem danh mục ${group}`} onClick={() => browse({ group })}>{group}</button>
                ))}
              </nav>
              <nav aria-label="Tiện ích mua hàng">
                <h2>Khám phá</h2>
                <button onClick={() => M("menu")}>Danh mục</button>
                <button onClick={() => M("filter")}>Lọc sản phẩm</button>
                <button onClick={() => M("promo")}>Ưu đãi hiện có</button>
                <button onClick={() => browse({ fav: true })}>Danh sách yêu thích</button>
              </nav>
              <nav aria-label="Tài khoản cuối trang">
                <h2>Tài khoản</h2>
                <button onClick={() => staff ? A(true) : u.role ? (B(u), M("profile")) : login()}>
                  {staff ? "Trang quản trị" : u.role ? "Hồ sơ cá nhân" : "Đăng nhập / Đăng ký"}
                </button>
                {!staff && <button aria-label="Xem đơn hàng của tôi" onClick={() => u.role ? M("orders") : login()}>Đơn hàng của tôi</button>}
                <button onClick={() => M("cart")}>Xem giỏ hàng</button>
              </nav>
            </div>
            <div className="foot-base">
              <span>© {new Date().getFullYear()} Fashion Shop</span>
              <button onClick={() => (staff ? A(true) : login())}>Quản trị cửa hàng ↗</button>
              <button className="foot-up" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                Về đầu trang <ArrowRight size={16} />
              </button>
            </div>
          </footer>
          {modal && (
            <Modal
              title={
                (
                  {
                    menu: "Danh mục",
                    promo: "Ưu đãi",
                    filter: "Lọc sản phẩm",
                    cart: "Giỏ hàng",
                    login: "Đăng nhập",
                    recovery: "Khôi phục mật khẩu",
                    register: "Tạo tài khoản",
                    detail: p.name,
                    checkout: "Thanh toán",
                    profile: "Tài khoản",
                    orders: "Đơn hàng của tôi",
                  } as Row
                )[modal]
              }
              close={() => M("")}
            >
              {modal === "menu" && (
                <div className="stack">
                  <button onClick={() => browse()}>Tất cả sản phẩm</button>
                  <button onClick={() => browse({ sort: "new" })}>
                    Hàng mới
                  </button>
                  {cats.map((c) => (
                    <button key={c._id} onClick={() => browse({ cat: c._id })}>
                      {c.name}
                    </button>
                  ))}
                  <button onClick={() => M("promo")}>Ưu đãi</button>
                </div>
              )}
              {modal === "promo" &&
                active(data.promotions)
                  .filter(
                    (x) =>
                      x.channel !== "pos" &&
                      Date.parse(x.ends_at) > Date.now() &&
                      Date.parse(x.starts_at) <= Date.now() &&
                      x.used_count < x.usage_limit,
                  )
                  .map((x) => (
                    <details open key={x._id}>
                      <summary>
                        {x.code} · {x.name}
                      </summary>
                      <p>
                        Đơn từ {money(x.min_order_value)} · Tối đa{" "}
                        {money(x.max_discount)}
                      </p>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(x.code);
                          T("Đã sao chép");
                        }}
                      >
                        Sao chép mã
                      </button>
                    </details>
                  ))}
              {modal === "filter" && (
                <div className="formgrid">
                  {[
                    ["Danh mục", "cat", opts(cats)],
                    ["Thương hiệu", "brand", opts(active(data.brands))],
                    [
                      "Giới tính",
                      "gender",
                      { unisex: "Unisex", male: "Nam", female: "Nữ" },
                    ],
                    ["Màu", "color"],
                    ["Kích thước", "size"],
                    ["Giá từ", "min"],
                    ["Đến", "max"],
                  ].map(([label, k, o]: any) => (
                    <Field
                      key={k}
                      label={label}
                      k={k}
                      d={filter}
                      set={(next: Row) => {
                        if (k === "cat" && next.cat) delete next.group;
                        F(next);
                      }}
                      type={k === "min" || k === "max" ? "number" : "text"}
                      options={
                        o ||
                        (["size", "color"].includes(k)
                          ? Object.fromEntries(
                              unique(vs.map((v) => v[k])).map((n) => [n, n]),
                            )
                          : undefined)
                      }
                    />
                  ))}
                  <button onClick={() => F({})}>Đặt lại</button>
                  <button
                    className="btn"
                    disabled={
                      filter.min < 0 ||
                      filter.max < 0 ||
                      (filter.max !== "" && filter.min > filter.max)
                    }
                    onClick={() => browse(filter)}
                  >
                    {filter.min < 0 ||
                    filter.max < 0 ||
                    (filter.max !== "" && filter.min > filter.max) ? (
                      "Kiểm tra khoảng giá"
                    ) : (
                      <>Xem {filtered.length} sản phẩm</>
                    )}
                  </button>
                </div>
              )}
              {modal === "detail" && (
                <div className="stack">
                  <div className="gallery">
                    <Photo p={p} i={index} />
                    {p.images.length > 1 && (
                      <button onClick={() => I((index + 1) % p.images.length)}>
                        Ảnh tiếp theo →
                      </button>
                    )}
                  </div>
                  <h2>{money(variant.selling_price)}</h2>
                  <span>
                    {p.description} {p.material} ·{" "}
                    {p.care || "Giặt nhẹ, phơi nơi thoáng mát."}
                  </span>
                  {["color", "size"].map((k) => (
                    <div className="row wrap" key={k}>
                      {k === "color" ? "Màu" : "Size"}
                      {unique(
                        p.variants
                          .filter(
                            (v: Row) =>
                              k === "color" || v.color === variant.color,
                          )
                          .map((v: Row) => v[k]),
                      ).map((a) => (
                        <button
                          className={variant[k] === a ? "btn" : "outline"}
                          key={a}
                          onClick={() =>
                            V(
                              (k === "color" &&
                                p.variants.find(
                                  (v: Row) =>
                                    v.color === a && v.size === variant.size,
                                )) ||
                                p.variants.find(
                                  (v: Row) =>
                                    v[k] === a &&
                                    (k === "color" ||
                                      v.color === variant.color),
                                ),
                            )
                          }
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  ))}
                  <small>
                    {variant.sku} · Còn {variant.available} sản phẩm
                  </small>
                  <button
                    className="btn"
                    disabled={!variant.available}
                    onClick={() => {
                      if (
                        add(
                          variant,
                          1 +
                            (cart.find((t) => t.variant_id === variant._id)
                              ?.quantity || 0),
                        )
                      )
                        M("cart");
                    }}
                  >
                    Thêm vào giỏ <ShoppingBag size={18} />
                  </button>
                </div>
              )}
              {modal === "cart" && (
                <div className="stack">
                  {!lines.length
                    ? "Giỏ hàng đang trống."
                    : lines.map((t) => (
                        <div className="row wrap" key={t.variant_id}>
                          {t.v && (
                            <>
                              <Photo p={t.p} />
                              <div className="grow">
                                {t.p.name}
                                <br />
                                <small>
                                  {t.v.color} / {t.v.size} ·{" "}
                                  {money(t.v.selling_price)}
                                </small>
                              </div>
                              {t.quantity > t.v.available && (
                                <small role="alert">
                                  Chỉ còn {t.v.available} sản phẩm. Hãy giảm số
                                  lượng hoặc xóa.
                                </small>
                              )}
                              <button
                                aria-label="Giảm số lượng"
                                onClick={() => add(t.v, t.quantity - 1)}
                              >
                                <Minus size={16} />
                              </button>
                              {t.quantity}
                              <button
                                aria-label="Tăng số lượng"
                                disabled={t.quantity >= t.v.available}
                                onClick={() => add(t.v, t.quantity + 1)}
                              >
                                <Plus size={16} />
                              </button>
                            </>
                          )}
                          {!t.v && "Đã ngừng bán"}
                          <button
                            aria-label="Xóa khỏi giỏ"
                            onClick={() =>
                              change(
                                cart.filter(
                                  (x) => x.variant_id !== t.variant_id,
                                ),
                              )
                            }
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      ))}
                  {!!lines.length && (
                    <>
                      <b>
                        Tạm tính　
                        {money(
                          lines.reduce(
                            (n, t) =>
                              n + t.quantity * (t.v?.selling_price || 0),
                            0,
                          ),
                        )}
                      </b>
                      <button
                        className="btn"
                        disabled={lines.some(
                          (t) => !t.v || t.quantity > t.v.available,
                        )}
                        onClick={() => {
                          if (!u.role) return login();
                          if (staff)
                            return T(
                              "Hãy dùng POS hoặc đăng nhập bằng tài khoản khách hàng",
                            );
                          Q({});
                          B({
                            receiver: u.full_name,
                            phone: u.phone,
                            detail: u.address,
                            delivery: "ship",
                            payment_method: "cod",
                          });
                          M("checkout");
                        }}
                      >
                        Thanh toán
                      </button>
                    </>
                  )}
                </div>
              )}
              {modal === "checkout" && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (busy) return;
                    if (
                      !String(form.receiver || "").trim() ||
                      !/^[0-9]{9,12}$/.test(String(form.phone || "").trim()) ||
                      !form.delivery ||
                      !form.payment_method ||
                      (form.delivery === "ship" &&
                        !String(form.detail || "").trim())
                    ) {
                      T(
                        "Kiểm tra người nhận, điện thoại (9–12 số), địa chỉ, giao hàng và thanh toán.",
                      );
                      return;
                    }
                    if (!quote._id) {
                      let r = await run("quote", payload);
                      if (r) Q(r);
                    } else if (
                      await run("orders", {
                        ...payload,
                        expected: quote.total_amount,
                        quote_id: quote._id,
                      })
                    ) {
                      change([]);
                      M("orders");
                    }
                  }}
                >
                  <button type="button" onClick={() => M("cart")}>
                    Quay lại giỏ hàng
                  </button>
                  {field("Người nhận", "receiver")}
                  {field("Số điện thoại", "phone")}
                  {field("Giao hàng", "delivery", "text", {
                    ship: "Giao tận nơi",
                    pickup: "Nhận tại cửa hàng",
                  })}
                  {form.delivery === "ship" &&
                    field("Địa chỉ đầy đủ", "detail")}
                  {field("Thanh toán", "payment_method", "text", {
                    cod: "Khi nhận hàng",
                    bank_transfer: "Chuyển khoản",
                  })}
                  {form.payment_method === "bank_transfer" &&
                    (data.settings.bank ||
                      "Liên hệ cửa hàng để nhận thông tin chuyển khoản")}
                  {field("Mã giảm giá", "promotion_code")}
                  {field("Ghi chú", "note")}
                  {quote._id && (
                    <p>
                      Hàng {money(quote.subtotal)} + Giao{" "}
                      {money(quote.shipping_fee)} − Giảm{" "}
                      {money(quote.discount_amount)}
                    </p>
                  )}
                  <button className="btn" disabled={busy}>
                    {quote._id
                      ? "Đặt hàng · " + money(quote.total_amount)
                      : "Kiểm tra tổng tiền"}
                  </button>
                </form>
              )}
              {["profile", "login", "register"].includes(modal) && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      await run(
                        modal,
                        form,
                        modal === "profile" ? "PUT" : "POST",
                      )
                    )
                      modal === "register" ? login() : M("");
                  }}
                >
                  {modal !== "login" && (
                    <>
                      {modal === "register" && (
                        <small>
                          Nhập email hoặc số điện thoại (9–12 số). Mật khẩu từ 8
                          đến 64 ký tự, tối đa 72 byte và không chỉ gồm khoảng
                          trắng.
                        </small>
                      )}
                      {field("Họ tên", "full_name")}
                      {field("Số điện thoại", "phone")}
                    </>
                  )}
                  {modal === "profile" ? (
                    <>
                      {field("Địa chỉ", "address")}
                      <button type="button" onClick={() => M("orders")}>
                        Đơn hàng của tôi →
                      </button>
                      <button type="button" onClick={logout}>
                        Đăng xuất
                      </button>
                    </>
                  ) : (
                    <>
                      {field(
                        modal === "login" ? "Email hoặc điện thoại" : "Email",
                        "email",
                      )}
                      {field("Mật khẩu", "password", "password")}
                    </>
                  )}
                  <button className="btn" disabled={busy}>
                    {modal === "profile"
                      ? "Cập nhật"
                      : modal === "login"
                        ? "Đăng nhập"
                        : "Đăng ký"}
                  </button>
                  {modal !== "profile" && (
                    <button
                      type="button"
                      onClick={() => {
                        B({});
                        M(modal === "login" ? "register" : "login");
                      }}
                    >
                      {modal === "login"
                        ? "Chưa có tài khoản? Đăng ký"
                        : "Đã có tài khoản? Đăng nhập"}
                    </button>
                  )}
                  {modal === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        B({ login: form.email || "" });
                        M("recovery");
                      }}
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </form>
              )}
              {modal === "recovery" && (
                <div className="stack">
                  {field("Email hoặc số điện thoại", "login")}
                  <button
                    disabled={recovering || !recoveryLogin || waitSeconds > 0}
                    className="outline"
                    onClick={async () => {
                      setRecovering(true);
                      try {
                        let res = await api("recovery", {
                          action: "request",
                          login: recoveryLogin,
                        });
                        setCooldown({
                          login: recoveryLogin,
                          until: Date.now() + 60000,
                        });
                        setSeconds(60);
                        T(res.message);
                      } catch (e: any) {
                        T(e.message);
                      } finally {
                        setRecovering(false);
                      }
                    }}
                  >
                    {waitSeconds
                      ? `Gửi lại sau ${waitSeconds}s`
                      : cooldown.login && cooldown.login === recoveryLogin
                        ? "Gửi lại mã"
                        : "Gửi yêu cầu"}
                  </button>
                  <p>
                    Nếu dùng email, mở{" "}
                    <a
                      style={{ color: "#1561bf" }}
                      target="_blank"
                      href="http://127.0.0.1:8025"
                    >
                      Mailpit trên máy này
                    </a>{" "}
                    và nhập mã mới nhất trong 5 phút. Sai 5 lần sẽ phải xin mã
                    mới. Nếu chỉ dùng số điện thoại, liên hệ Admin xác minh yêu
                    cầu.
                  </p>
                  {field("Mã OTP", "otp")}
                  {field("Mật khẩu mới", "password", "password")}
                  <button
                    className="btn"
                    disabled={recovering}
                    onClick={async () => {
                      setRecovering(true);
                      try {
                        let res = await api("recovery", {
                          ...form,
                          action: "reset",
                        });
                        if (res.success) {
                          setCooldown({ login: "", until: 0 });
                          setSeconds(0);
                          T("Đã đổi mật khẩu");
                          login();
                        } else T("Kiểm tra tài khoản hoặc liên hệ Admin");
                      } catch (e: any) {
                        T(e.message);
                      } finally {
                        setRecovering(false);
                      }
                    }}
                  >
                    Đổi mật khẩu
                  </button>
                  <button onClick={login}>Trở về đăng nhập</button>
                </div>
              )}
              {modal === "orders" && <Orders {...{ data, run }} />}
            </Modal>
          )}
        </>
      )}
    </>
  );
}
