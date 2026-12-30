"use client";
import Pos from "./pos";
import Reports, { Backups, financial } from "./reports";
import { useState } from "react";
import {
  LayoutDashboard,
  Shirt,
  Warehouse,
  Boxes,
  Users,
  Tags,
  Settings,
  Receipt,
  Store,
  LogOut,
  ClipboardList,
  ChartColumn,
  Truck,
  History,
  ScanBarcode,
  Plus,
  Pencil,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import {
  api,
  Row,
  Field,
  Modal,
  Orders,
  Photo,
  opts,
  str,
  money,
  date,
  states,
} from "./shared";
const roles = {
  ADMIN: "Quản trị viên",
  MANAGER: "Quản lý",
  SALES: "Bán hàng",
  WAREHOUSE: "Nhân viên kho",
  CUSTOMER: "Khách hàng",
  ACCOUNTANT: "Kế toán",
};
const menu: Row = {
  dashboard: ["Tổng quan", LayoutDashboard, "AM"],
  pos: ["Bán tại quầy", ScanBarcode, "AMS"],
  orders: ["Đơn hàng", Receipt, "AMSW"],
  products: ["Sản phẩm", Shirt, "AMSW"],
  categories: ["Danh mục", Boxes, "AM"],
  brands: ["Thương hiệu", Tags, "AM"],
  promotions: ["Khuyến mãi", Tags, "AMS"],
  inventory: ["Tồn kho", Warehouse, "AMSW"],
  issues: ["Phiếu xuất", ClipboardList, "AMW"],
  reports: ["Báo cáo", LayoutDashboard, "AMW"],
  backups: ["Sao lưu", History, "A"],
  purchase_orders: ["Nhập hàng", Truck, "AMW"],
  counts: ["Kiểm kê", ClipboardList, "AMW"],
  stock_movements: ["Thẻ kho", History, "AMSW"],
  suppliers: ["Nhà cung cấp", Store, "AMW"],
  customers: ["Khách hàng", Users, "AMS"],
  users: ["Tài khoản", Users, "A"],
  audit_logs: ["Nhật ký", History, "A"],
  settings: ["Cấu hình", Settings, "A"],
};
const status = { active: "Hoạt động", hidden: "Ẩn" };
function Table({ heads, rows }: any) {
  return (
    <div className="tablebox">
      <table>
        <thead>
          <tr>
            {heads.split("|").map((x: string) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r: any[], i: number) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j}>{x}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>Không có dữ liệu</p>}
    </div>
  );
}
function Dashboard({ data, vs }: any) {
  const [unit, U] = useState("day");
  const [from, F] = useState(""),
    [to, T] = useState("");
  const day = (x: Row) =>
    new Date(new Date(x.completed_at || x.created_at).getTime() + 25200000)
      .toISOString()
      .slice(0, 10);
  const orders = data.orders.filter(
    (x: Row) => (!from || day(x) >= from) && (!to || day(x) <= to),
  );
  let sales = 0,
    profit = 0,
    done = 0;
  const totals: Row = {},
    best: Row = Object.create(null);
  for (const x of orders)
    if (
      ["completed", "partially_returned", "returned"].includes(
        x.order_status,
      ) &&
      !["unpaid", "void", "failed"].includes(x.payment_status) &&
      (x.order_status !== "returned" || x.returns)
    ) {
      const [n, , margin] = financial(x);
      sales += n;
      done++;
      profit += margin;
      for (let t of x.items) {
        best[t.product_name] =
          (best[t.product_name] || 0) + t.quantity - (t.returned || 0);
      }
      for (const request of x.returns || [])
        if (request.status === "approved")
          for (const t of request.items)
            if (t.replacement_name)
              best[t.replacement_name] =
                (best[t.replacement_name] || 0) + t.qty;
      const k = day(x).slice(0, unit === "day" ? 10 : 7);
      totals[k] = (totals[k] || 0) + n;
    }
  let max = Math.max(1, ...Object.values(totals));
  const low = vs.filter((v: Row) => v.available <= v.min_stock);
  return (
    <>
      <div className="row wrap">
        <label>
          Từ ngày
          <input type="date" value={from} onChange={(e) => F(e.target.value)} />
        </label>
        <label>
          Đến ngày
          <input type="date" value={to} onChange={(e) => T(e.target.value)} />
        </label>
        <button
          onClick={() => {
            F("");
            T("");
          }}
        >
          Toàn bộ
        </button>
      </div>
      <div className="stats">
        {[
          ["Doanh thu", money(sales)],
          ["Lợi nhuận gộp", money(profit)],
          ["Hoàn tất / Tổng đơn", done + " / " + orders.length],
          [
            "Đơn hủy",
            orders.filter((x: Row) => x.order_status === "cancelled").length,
          ],
          [
            "Giá trị tồn",
            money(
              vs.reduce(
                (n: number, v: Row) => n + v.quantity * v.cost_price,
                0,
              ),
            ),
          ],
          ["SKU sắp hết", low.length],
        ].map(([k, v]) => (
          <section key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </section>
        ))}
      </div>
      <section>
        <h3>
          <ChartColumn /> Doanh thu{" "}
          <select
            style={{ width: 140 }}
            value={unit}
            onChange={(e) => U(e.target.value)}
          >
            <option value="day">Theo ngày</option>
            <option value="month">Theo tháng</option>
          </select>
        </h3>
        {!done && "Chưa có giao dịch hoàn tất"}
        {Object.keys(totals)
          .sort()
          .map((d) => (
            <div key={d} className="bar">
              <span>{d}</span>
              <i style={{ width: (100 * totals[d]) / max + "%" }} />
              {money(totals[d])}
            </div>
          ))}
      </section>
      <Table
        heads="Sản phẩm bán chạy|Đã bán"
        rows={Object.keys(best)
          .sort((a, b) => best[b] - best[a])
          .slice(0, 8)
          .map((k) => [k, best[k]])}
      />
      <Table
        heads="Cảnh báo tồn thấp|Khả dụng|Ngưỡng"
        rows={low.map((v: Row) => [v.sku, v.available, v.min_stock])}
      />
    </>
  );
}
export default function Admin({ data, run, logout, shop, notify }: any) {
  const user = data.user,
    role = user.role === "ACCOUNTANT" ? "C" : user.role[0],
    manager = "AM".includes(role);
  const [uploading, setUploading] = useState(false);
  const [tab, G] = useState(
      manager || role === "C"
        ? "dashboard"
        : role === "S"
          ? "pos"
          : role === "W"
            ? "inventory"
            : "profile",
    ),
    [q, Q] = useState(""),
    [d, D] = useState<Row>({ payment_method: "cash" }),
    [open, M] = useState(false),
    [items, L] = useState<Row[]>([]),
    [sku, K] = useState("");
  const pos = tab === "pos",
    po = tab === "purchase_orders",
    product = tab === "products";
  const vs: Row[] = data.products.flatMap((p: Row) =>
    p.variants.map((v: Row) => ({
      ...v,
      name: p.name,
      status: p.status,
      category_id: p.category_id,
    })),
  );
  const refs = new Map<string, string>();
  for (const a of ["products", "orders", "purchase_orders", "counts", "issues"])
    for (const row of data[a] || [])
      refs.set(
        row._id,
        row.issue_code ||
          row.code ||
          row.purchase_order_code ||
          row.order_code ||
          row.product_code ||
          row._id,
      );
  const find = (id: string) => vs.find((v) => v._id === id) || {};
  const rows: Row[] = (
    tab === "inventory" ? vs : data[tab] instanceof Array ? data[tab] : []
  ).filter((x: Row) =>
    tab === "products"
      ? [
          x.name,
          x.product_code,
          ...x.variants.flatMap((v: Row) => [
            v.sku,
            v.barcode,
            v.color,
            v.size,
          ]),
        ].some((value) => str(value).includes(str(q).trim()))
      : str([
          JSON.stringify(x),
          find(x.variant_id).sku,
          refs.get(x.reference_id),
        ]).includes(str(q)),
  );
  const edit = (x: Row = {}) => {
    D({
      status: "active",
      images: [],
      variants: [],
      payment_method: "cash",
      gender: "unisex",
      scope: "all",
      channel: "all",
      audience: "all",
      per_customer: 0,
      ...x,
      detail: x.address?.detail,
      starts_at:
        x.starts_at &&
        new Date(Date.parse(x.starts_at) + 25200000).toISOString().slice(0, 10),
      ends_at:
        x.ends_at &&
        new Date(Date.parse(x.ends_at) + 25200000).toISOString().slice(0, 10),
    });
    M(true);
    K("");
    L([]);
  };
  const field = (
    label: string,
    k: string,
    type = "text",
    options?: Row,
    required = false,
  ) => <Field {...{ d, set: D, label, k, type, options, required }} />;
  const variant = (
    v: Row,
    i: number,
    label: string,
    k: string,
    type = "text",
  ) => (
    <Field
      key={k}
      {...{
        label,
        k,
        type,
        d: v,
        set: (x: Row) =>
          D({
            ...d,
            variants: d.variants.map((r: Row, j: number) => (i === j ? x : r)),
          }),
      }}
    />
  );
  const action = (x: Row) => (
    <button title="Chỉnh sửa" onClick={() => edit(x)}>
      <Pencil size={16} />
    </button>
  );
  async function save(e: any) {
    e.preventDefault();
    let path = product
      ? "products" + (d._id ? "/" + d._id : "")
      : tab === "counts"
        ? "stock/count"
        : "manage/" + tab;
    if (uploading) return;
    if (await run(path, d, product && d._id ? "PUT" : "POST")) M(false);
  }
  function scan() {
    if (!sku.trim()) return;
    let v = vs.find(
      (v) =>
        v.status === "active" &&
        (v.sku === sku.trim().toUpperCase() ||
          v.barcode?.toUpperCase() === sku.trim().toUpperCase()),
    );
    if (!v) return notify("Không tìm thấy SKU");
    const prev = items.find((t) => t.variant_id === v._id);
    if (!po && (prev?.quantity || 0) >= v.available)
      return notify("Vượt tồn khả dụng");
    L(
      prev
        ? items.map((t) =>
            t === prev ? { ...t, quantity: t.quantity + 1 } : t,
          )
        : [
            ...items,
            { variant_id: v._id, quantity: 1, unit_cost: v.cost_price || 0 },
          ],
    );
    K("");
  }
  const basket = (
    <div className="stack">
      {po &&
        field(
          "Nhà cung cấp",
          "supplier_id",
          "text",
          opts(data.suppliers.filter((x: Row) => x.status === "active")),
        )}
      <div className="row">
        <input
          list="skus"
          placeholder="Quét mã vạch hoặc nhập SKU"
          value={sku}
          onChange={(e) => K(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              scan();
            }
          }}
        />
        <button className="btn" onClick={scan}>
          Thêm
        </button>
      </div>
      <datalist id="skus">
        {vs.map((v) => (
          <option key={v._id} value={v.sku}>
            {v.name} · còn {v.available}
          </option>
        ))}
      </datalist>
      {items.map((t) => {
        let v = find(t.variant_id);
        return (
          <div className="row wrap" key={t.variant_id}>
            <div className="grow">
              {v.name}
              <br />
              <small>
                {v.sku} · Còn {v.available}
              </small>
            </div>
            {(po ? ["quantity", "unit_cost"] : ["quantity"]).map((k) => (
              <label key={k}>
                {k === "quantity" ? "SL" : "Giá nhập"}
                <input
                  style={{ width: k === "quantity" ? 72 : 120 }}
                  type="number"
                  min="1"
                  value={t[k]}
                  onChange={(e) =>
                    L(
                      items.map((x) =>
                        x === t ? { ...x, [k]: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
              </label>
            ))}
            {money(t.quantity * (po ? t.unit_cost : v.cost_price))}
            <button onClick={() => L(items.filter((x) => x !== t))}>
              <Trash2 size={16} />
            </button>
          </div>
        );
      })}
      {field("Ghi chú", "note")}
      {pos &&
        field("Thanh toán", "payment_method", "text", {
          cash: "Tiền mặt",
          bank_transfer: "Chuyển khoản",
        })}
      <h2>
        {tab === "issues" && "Tổng giá vốn "}
        {money(
          items.reduce(
            (n, t) =>
              n +
              t.quantity * (po ? t.unit_cost : find(t.variant_id).cost_price),
            0,
          ),
        )}
      </h2>
      <button
        disabled={!items.length}
        className="btn"
        onClick={async () => {
          if (
            items.some(
              (t) =>
                !Number.isInteger(t.quantity) ||
                t.quantity <= 0 ||
                t.quantity > 100000 ||
                (!po
                  ? t.quantity > find(t.variant_id).available
                  : !Number.isInteger(t.unit_cost) ||
                    t.unit_cost <= 0 ||
                    t.unit_cost > 1000000000),
            )
          )
            return notify("Kiểm tra số lượng, tồn kho và đơn giá");
          if (po && !d.supplier_id) return notify("Hãy chọn nhà cung cấp");
          if (tab === "issues") {
            if (!d.note?.trim()) return notify("Cần lý do xuất kho");
            if (!confirm("Xác nhận xuất kho?")) return;
            const result = await run("issues", { items, note: d.note });
            if (result) {
              M(false);
              L([]);
            }
            return;
          }
          if (pos && !confirm("Đã nhận đủ tiền?")) return;
          let result = await run(po ? "purchases" : "orders", {
            ...d,
            items,
            channel: pos ? "pos" : "purchase",
            expected: pos
              ? items.reduce(
                  (sum, t) =>
                    sum + t.quantity * find(t.variant_id).selling_price,
                  0,
                )
              : undefined,
          });
          if (result) {
            L([]);
            M(false);
            D({ payment_method: "cash" });
            if (pos) {
              Q(result.order_code);
              G("orders");
            }
          }
        }}
      >
        {po ? "Tạo phiếu nhập" : "Xuất kho"}
      </button>
    </div>
  );
  return (
    <div className="admin">
      <aside>
        <b>FASHION SHOP</b>
        {Object.entries(menu)
          .filter(([, m]) => m[2].includes(role))
          .map(([k, [label, Icon]]) => (
            <button
              key={k}
              className={tab === k ? "current" : ""}
              onClick={() => {
                G(k);
                Q("");
                D(
                  k === "settings" ? data.settings : { payment_method: "cash" },
                );
                K("");
                L([]);
              }}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        <button onClick={shop}>
          <ArrowUpRight size={17} />
          Cửa hàng
        </button>
        <button onClick={logout}>
          <LogOut size={17} />
          Đăng xuất
        </button>
      </aside>
      <div className="work">
        <div className="row between">
          <h2>{menu[tab]?.[0] || "Tài khoản"}</h2>
          <span>
            {user.full_name} · {(roles as Row)[user.role]}
          </span>
        </div>
        {![
          "dashboard",
          "settings",
          "pos",
          "profile",
          "reports",
          "backups",
        ].includes(tab) && (
          <div className="row">
            <input
              placeholder="Tìm kiếm…"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            {[
              "products",
              "users",
              "counts",
              "purchase_orders",
              "issues",
              "categories",
              "brands",
              "promotions",
              "suppliers",
            ].includes(tab) &&
              (!["products", "promotions"].includes(tab) || manager) && (
                <button className="btn" onClick={() => edit()}>
                  <Plus size={17} />
                  Tạo mới
                </button>
              )}
          </div>
        )}
        {tab === "dashboard" && <Dashboard {...{ data, vs }} />}
        {tab === "orders" && (
          <section>
            <Orders {...{ data, run, q, staff: true }} />
          </section>
        )}
        {pos && (
          <Pos
            data={data}
            run={run}
            vs={vs}
            notify={notify}
            finish={(code: string) => {
              Q(code);
              G("orders");
            }}
          />
        )}
        {tab === "reports" && <Reports {...{ data, vs, run }} />}
        {tab === "backups" && <Backups notify={notify} />}
        {tab === "issues" && (
          <Table
            heads="Phiếu|Ngày|Người xuất|Nội dung|Chi tiết"
            rows={rows
              .reverse()
              .map((x) => [
                x.code,
                date(x.created_at),
                x.by,
                x.note,
                x.items.map((t: Row) => t.sku + " × " + t.quantity).join(", "),
              ])}
          />
        )}
        {product && (
          <Table
            heads="Ảnh|Sản phẩm|Mã|Giá từ|SKU|Trạng thái|Thao tác"
            rows={rows.map((x) => [
              <Photo p={x} />,
              x.name,
              x.product_code,
              money(x.price),
              x.variants.length,
              states[x.status],
              !manager ? (
                <details>
                  <summary>Xem SKU</summary>
                  {x.variants.map((v: Row) => (
                    <p key={v._id}>
                      {v.sku} · {money(v.selling_price)}
                    </p>
                  ))}
                </details>
              ) : (
                <div className="row">
                  {action(x)}
                  <button
                    onClick={async () => {
                      if (confirm("Xóa hoặc ẩn " + x.name + "?")) {
                        let r = await run(
                          "products/" + x._id,
                          undefined,
                          "DELETE",
                        );
                        if (r)
                          notify(
                            r.status === "hidden"
                              ? "Đã ẩn vì có lịch sử giao dịch"
                              : "Đã xóa",
                          );
                      }
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ),
            ])}
          />
        )}
        {tab === "inventory" && (
          <Table
            heads="SKU|Mẫu|Thực tế|Đang giữ|Khả dụng|Ngưỡng|Hàng lỗi|Giá vốn"
            rows={rows.map((x) => [
              x.sku,
              x.name,
              x.quantity,
              x.quantity - x.available,
              x.available <= x.min_stock ? (
                <b className="text-red-600">{x.available} · Tồn thấp</b>
              ) : (
                x.available
              ),
              x.min_stock,
              x.damaged || 0,
              role === "S" ? "—" : money(x.cost_price),
            ])}
          />
        )}
        {tab === "stock_movements" && (
          <Table
            heads="Ngày|SKU|Loại|Thay đổi|Giữ hàng|Trước|Sau|Hàng lỗi|Chứng từ|Người thực hiện"
            rows={rows
              .reverse()
              .map((x) => [
                date(x.created_at),
                find(x.variant_id).sku,
                x.movement_type,
                x.quantity_change,
                x.reserved_change || 0,
                x.before ?? "—",
                x.after ?? "—",
                x.damaged_change || 0,
                x.reference_code ||
                  refs.get(x.reference_id) ||
                  x.movement_code ||
                  "—",
                x.actor || x.created_by,
              ])}
          />
        )}
        {tab === "counts" && (
          <Table
            heads="Phiếu|Người lập|Người duyệt|Ngày|SKU|Hệ thống|Kiểm đếm|Chênh lệch|Ghi chú|Trạng thái"
            rows={rows.reverse().map((x) => [
              x.code,
              x.actor,
              x.reviewer,
              date(x.created_at),
              find(x.variant_id).sku,
              x.before,
              x.actual,
              x.actual - x.before,
              x.note,
              manager && x.status === "pending" ? (
                <div className="row">
                  {["approve", "reject"].map((k) => (
                    <button
                      key={k}
                      onClick={() => run("stock/" + k, { id: x._id })}
                    >
                      {states[k]}
                    </button>
                  ))}
                </div>
              ) : (
                states[x.status]
              ),
            ])}
          />
        )}
        {po && (
          <Table
            heads="Phiếu|Nhà cung cấp|Chi tiết|Tổng|Trạng thái"
            rows={rows.reverse().map((x) => [
              x.purchase_order_code,
              opts(data.suppliers)[x.supplier_id],
              <details>
                <summary>{x.items.length} SKU</summary>
                {x.items.map((t: Row) => (
                  <p key={t.sku}>
                    {t.sku} × {t.quantity} · {money(t.unit_cost)}
                  </p>
                ))}
                {x.note}
              </details>,
              money(x.total_amount),
              x.status === "pending" ? (
                <button
                  className="btn"
                  onClick={() =>
                    confirm("Xác nhận đã nhận hàng?") &&
                    run("stock/receive", { id: x._id })
                  }
                >
                  Nhập kho
                </button>
              ) : (
                states[x.status]
              ),
            ])}
          />
        )}
        {["categories", "brands", "suppliers", "promotions"].includes(tab) && (
          <Table
            heads="Tên|Mã|Thông tin|Trạng thái|Sửa"
            rows={rows.map((x) => [
              x.name,
              x.supplier_code || x.code,
              x.phone || x.type,
              states[x.status] || x.status,
              (manager || tab === "suppliers") && action(x),
            ])}
          />
        )}
        {tab === "users" && (
          <Table
            heads="Tên|Email|Vai trò|Trạng thái|Sửa"
            rows={rows.map((x) => [
              x.full_name,
              x.email,
              (roles as Row)[x.role],
              states[x.status],
              x.role === "ACCOUNTANT"
                ? "Ngừng sử dụng"
                : x._id !== user._id && (
                    <div className="row">
                      {action(x)}
                      {x.reset_requested && "Yêu cầu đặt lại"}
                      {Date.parse(x.lock_until) > Date.now() && (
                        <button
                          onClick={() =>
                            run("manage/users", { _id: x._id, unlock: "yes" })
                          }
                        >
                          Mở khóa tạm
                        </button>
                      )}
                    </div>
                  ),
            ])}
          />
        )}
        {tab === "customers" && (
          <Table
            heads="Mã|Tên|Email|Điện thoại|Trạng thái|Đơn hàng|Sửa"
            rows={rows.map((x) => [
              x.customer_code,
              x.full_name,
              x.email,
              x.phone,
              states[x.status],
              <details>
                <summary>Lịch sử</summary>
                {data.orders
                  .filter((o: Row) => o.customer_id === x._id)
                  .map((o: Row) => (
                    <p key={o._id}>
                      {o.order_code} · {money(o.total_amount)} ·{" "}
                      {states[o.order_status]}
                    </p>
                  ))}
              </details>,
              action(x),
            ])}
          />
        )}
        {tab === "audit_logs" && (
          <Table
            heads="Ngày|Người dùng|Thao tác|Chi tiết"
            rows={rows
              .reverse()
              .map((x) => [
                date(x.created_at),
                x.email || x.user_id,
                x.action,
                x.description,
              ])}
          />
        )}
        {tab === "settings" && (
          <section className="stack">
            {field("Phí giao hàng", "fee", "number")}
            {field("Hướng dẫn chuyển khoản", "bank")}
            <button className="btn" onClick={save}>
              Lưu cấu hình
            </button>
          </section>
        )}
      </div>
      {open && (
        <Modal
          title={menu[tab][0]}
          close={() => {
            if (!uploading) M(false);
          }}
        >
          {po || tab === "issues" ? (
            basket
          ) : (
            <form className="stack" onSubmit={save}>
              <div className="formgrid">
                {tab === "counts" ? (
                  <>
                    {field(
                      "SKU",
                      "variant_id",
                      "text",
                      Object.fromEntries(vs.map((v) => [v._id, v.sku])),
                    )}
                    {field("Thực tế", "actual", "number")}
                    {field("Ghi chú", "note")}
                  </>
                ) : tab === "customers" ? (
                  <>
                    {field("Họ tên", "full_name")}
                    {field("Điện thoại", "phone")}
                    {field("Địa chỉ", "address")}
                  </>
                ) : tab === "users" ? (
                  <>
                    {field("Họ tên", "full_name")}
                    {field("Email", "email", "email")}
                    {field("Số điện thoại", "phone")}
                    {field("Đặt mật khẩu mới", "password", "password")}
                    {d.role !== "CUSTOMER" &&
                      field("Vai trò", "role", "text", {
                        ADMIN: roles.ADMIN,
                        MANAGER: roles.MANAGER,
                        SALES: roles.SALES,
                        WAREHOUSE: roles.WAREHOUSE,
                      })}
                    {field("Trạng thái", "status", "text", {
                      active: "Hoạt động",
                      locked: "Khóa",
                    })}
                  </>
                ) : (
                  <>
                    {field("Tên", "name", "text", undefined, true)}
                    {field(
                      "Trạng thái",
                      "status",
                      "text",
                      tab === "promotions"
                        ? { ...status, expired: "Hết hạn" }
                        : status,
                    )}
                  </>
                )}
                {tab === "suppliers" && (
                  <>
                    {field("Người liên hệ", "contact_name")}
                    {field("Điện thoại", "phone")}
                    {field("Email", "email")}
                    {field("Địa chỉ", "detail")}
                    {field("Ghi chú", "note")}
                  </>
                )}
                {tab === "promotions" && (
                  <>
                    {field("Mã", "code")}
                    {field("Kênh bán", "channel", "text", {
                      all: "Tất cả",
                      online: "Online",
                      pos: "POS",
                    })}
                    {field("Đối tượng", "audience", "text", {
                      all: "Tất cả",
                      new: "Khách mới",
                    })}
                    {field(
                      "Giới hạn mỗi khách (0 = không giới hạn)",
                      "per_customer",
                      "number",
                    )}
                    {field("Phạm vi", "scope", "text", {
                      all: "Tất cả",
                      product: "Sản phẩm",
                      category: "Danh mục",
                      brand: "Thương hiệu",
                    })}
                    {d.scope !== "all" &&
                      field(
                        "Áp dụng cho",
                        "target",
                        "text",
                        opts(
                          d.scope === "product"
                            ? data.products
                            : d.scope === "category"
                              ? data.categories
                              : data.brands,
                        ),
                        true,
                      )}
                    {field("Loại", "type", "text", {
                      percentage: "%",
                      fixed_amount: "VNĐ",
                      shipping: "Vận chuyển",
                    })}
                    {field("Giá trị", "value", "number")}
                    {field("Giảm tối đa", "max_discount", "number")}
                    {field("Đơn tối thiểu", "min_order_value", "number")}
                    {field("Số lượt", "usage_limit", "number")}
                    {field("Bắt đầu", "starts_at", "date")}
                    {field("Kết thúc", "ends_at", "date")}
                  </>
                )}
                {product && (
                  <>
                    <label>
                      Giá chung (áp dụng tất cả SKU)
                      <input
                        type="number"
                        min={1}
                        required
                        value={d.price ?? ""}
                        onChange={(e) =>
                          D({
                            ...d,
                            price: +e.target.value,
                            variants: d.variants.map((v: Row) => ({
                              ...v,
                              selling_price: +e.target.value,
                            })),
                          })
                        }
                      />
                    </label>
                    {field(
                      "Danh mục",
                      "category_id",
                      "text",
                      opts(data.categories),
                    )}
                    {field(
                      "Thương hiệu",
                      "brand_id",
                      "text",
                      opts(data.brands),
                    )}
                    {field("Giới tính", "gender", "text", {
                      unisex: "Unisex",
                      male: "Nam",
                      female: "Nữ",
                    })}
                    {field("Chất liệu", "material")}
                    {field("Bảo quản", "care")}
                    {field("Mô tả", "description", "textarea")}
                    <label>
                      Tải ảnh
                      <input
                        disabled={uploading}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          let file = e.target.files?.[0];
                          if (file) {
                            setUploading(true);
                            e.target.value = "";
                            let f = new FormData();
                            f.append("file", file);
                            try {
                              let r = await api("products/upload", f);
                              D((x) => ({
                                ...x,
                                images: [...x.images, r.url],
                              }));
                            } catch (err: any) {
                              notify(err.message);
                            } finally {
                              setUploading(false);
                            }
                          }
                        }}
                      />
                    </label>
                  </>
                )}
              </div>
              {product && (
                <>
                  <div className="row wrap">
                    {d.images.map((src: string, i: number) => (
                      <button
                        title="Xóa ảnh"
                        key={i}
                        type="button"
                        onClick={() =>
                          D({
                            ...d,
                            images: d.images.filter(
                              (_: any, j: number) => i !== j,
                            ),
                          })
                        }
                      >
                        <Photo p={d} i={i} />×
                      </button>
                    ))}
                  </div>
                  {d.variants.map((v: Row, i: number) => (
                    <details key={i} open={!v._id}>
                      <summary>
                        {v.sku || "SKU mới"} · {money(v.selling_price)}
                      </summary>
                      <div className="formgrid">
                        {variant(v, i, "SKU", "sku")}
                        {variant(v, i, "Barcode", "barcode")}
                        {variant(v, i, "Màu", "color")}
                        {variant(v, i, "Size", "size")}
                        {variant(v, i, "Giá bán", "selling_price", "number")}
                        {variant(v, i, "Giá vốn", "cost_price", "number")}
                        {variant(v, i, "Ngưỡng", "min_stock", "number")}
                        {!v._id &&
                          variant(v, i, "Tồn đầu", "quantity", "number")}
                        {!v._id && (
                          <button
                            type="button"
                            className="outline"
                            onClick={() =>
                              D({
                                ...d,
                                variants: d.variants.filter(
                                  (_: Row, j: number) => i !== j,
                                ),
                              })
                            }
                          >
                            Bỏ SKU mới
                          </button>
                        )}
                      </div>
                    </details>
                  ))}
                  <button
                    type="button"
                    className="outline"
                    onClick={() =>
                      D({
                        ...d,
                        variants: [
                          ...d.variants,
                          {
                            selling_price: d.price,
                            color: "Đen",
                            size: "M",
                            cost_price: 0,
                            min_stock: 5,
                            quantity: 0,
                          },
                        ],
                      })
                    }
                  >
                    + Thêm SKU
                  </button>
                </>
              )}
              <button disabled={uploading} className="btn">
                {uploading ? "Đang tải ảnh…" : "Lưu"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
