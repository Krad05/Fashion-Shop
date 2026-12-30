"use client";
import { Bill } from "./pos";
import { useState } from "react";
import { X } from "lucide-react";
export type Row = Record<string, any>;
export const host = "http://127.0.0.1:5088";
export async function api(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
) {
  const headers: Row = {},
    token = localStorage.token;
  if (token) headers.Authorization = "Bearer " + token;
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  let res = await fetch(host + "/api/" + path, { headers, method, body });
  let data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && localStorage.token === token)
    delete localStorage.token;
  if (!res.ok) throw Error(data.message || "Không thể thực hiện yêu cầu");
  return data;
}
export const money = (v: number) =>
  Number(v || 0).toLocaleString("vi-VN") + " ₫";
export const date = (v: any) =>
  v ? new Date(v).toLocaleDateString("vi-VN") : "—";
export const states: Row = {
  delivered: "Giao thành công",
  delivery_failed: "Giao thất bại",
  returning: "Đang hoàn hàng",
  returned_to_stock: "Đã hoàn hàng",
  partially_returned: "Đã trả một phần",
  transfer_pending: "Chờ xác nhận chuyển khoản",
  refund_pending: "Chờ hoàn tiền",
  partially_refunded: "Đã hoàn một phần",
  failed: "Thanh toán thất bại",
  balance_due: "Cần thu thêm",
  void: "Đã hủy thanh toán",
  refund: "Xác nhận hoàn tiền",
  collect: "Thu chênh lệch",
  tracking: "Cập nhật vận chuyển",
  request: "Yêu cầu đổi trả",
  payment_failed: "Thanh toán thất bại",
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang đóng gói",
  shipping: "Đang giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  returned: "Đã trả",
  paid: "Đã thanh toán",
  unpaid: "Chưa thanh toán",
  refunded: "Đã hoàn tiền",
  received: "Đã nhập",
  active: "Hoạt động",
  hidden: "Đã ẩn",
  locked: "Đã khóa",
  expired: "Hết hạn",
  approve: "Đã duyệt",
  reject: "Từ chối",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
  cod: "COD",
};
export function Photo({ p, i = 0 }: { p: Row; i?: number }) {
  let url = p.images?.[i] || "grid:18",
    n = Number(url.split(":")[1]);
  return (
    <div
      className="photo"
      role="img"
      aria-label={p.name}
      style={
        url.startsWith("grid:")
          ? {
              backgroundImage: "url(/grid.png)",
              backgroundSize: "406% 508%",
              backgroundPosition:
                0.25 +
                (n % 4) * 33.16 +
                "% " +
                (0.2 + Math.floor(n / 4) * 24.9) +
                "%",
            }
          : { backgroundImage: "url(" + host + url + ")" }
      }
    />
  );
}
export function Modal({ title, close, children }: any) {
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="modal">
        <div className="row between mb-5">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Đóng">
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Field({
  label,
  k,
  d,
  set,
  options,
  type = "text",
  required = false,
}: any) {
  const props = {
    value: d[k] ?? "",
    required,
    onChange: (e: any) =>
      set({
        ...d,
        [k]:
          !options && type === "number" && e.target.value !== ""
            ? Number(e.target.value)
            : e.target.value,
      }),
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>
          <option value="">Chọn…</option>
          {Object.entries(options).map(([v, l]) => (
            <option key={v} value={v}>
              {String(l)}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} />
      ) : (
        <input {...props} type={type} min={type === "number" ? 0 : undefined} />
      )}
    </label>
  );
}
export const opts = (rows: Row[]) =>
  Object.fromEntries(rows.map((x) => [x._id, x.name]));
export const unique = (a: any[]) => [...new Set(a.filter(Boolean))];
export const str = (s: any) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
export const day = (x: any) =>
  x ? new Date(Date.parse(x) + 25200000).toISOString().slice(0, 10) : "";
const flow: Row = {
  pending: ["confirmed"],
  confirmed: ["processing"],
  processing: ["shipping"],
  shipping: ["delivered", "delivery_failed"],
  delivered: ["completed"],
  delivery_failed: ["shipping", "returning"],
  returning: ["returned_to_stock"],
};
export const orderStates = [
  ...Object.keys(flow),
  "completed",
  "partially_returned",
  "returned",
  "cancelled",
  "returned_to_stock",
];
export function Orders({ data, run, staff = false, q = "" }: any) {
  const [filter, F] = useState(""),
    [from, A] = useState(""),
    [to, B] = useState("");
  const rows = data.orders
    .filter(
      (o: Row) =>
        (!from || day(o.created_at) >= from) &&
        (!to || day(o.created_at) <= to) &&
        (!filter ||
          o.order_status === filter ||
          o.payment_status === filter ||
          (filter === "returns" && o.return_status)) &&
        str([
          o.order_code,
          o.tracking,
          o.shipping_address?.receiver,
          o.shipping_address?.phone,
          o.buyer,
          o.buyer_phone,
          ...o.items.map((t: Row) => t.sku),
        ]).includes(str(q)),
    )
    .reverse();
  return (
    <>
      <div className="formgrid">
        <label>
          Từ ngày
          <input type="date" value={from} onChange={(e) => A(e.target.value)} />
        </label>
        <label>
          Đến ngày
          <input type="date" value={to} onChange={(e) => B(e.target.value)} />
        </label>
      </div>
      <select value={filter} onChange={(e) => F(e.target.value)}>
        <option value="">Tất cả đơn hàng</option>
        {[
          ...orderStates,
          "unpaid",
          "paid",
          "refund_pending",
          "refunded",
          "partially_refunded",
          "void",
          "balance_due",
          "transfer_pending",
          "failed",
          "returns",
        ].map((k) => (
          <option key={k} value={k}>
            {states[k] || "Yêu cầu đổi trả"}
          </option>
        ))}
      </select>
      {!rows.length && <p>Chưa có đơn hàng.</p>}
      {rows.map((o: Row) => (
        <Order key={o._id} {...{ data, run, staff, o }} />
      ))}
    </>
  );
}
function Order({ data, run, staff, o }: any) {
  const [mode, M] = useState(""),
    [d, D] = useState<Row>({});
  const st = o.order_status,
    p = o.payment_status,
    a = o.shipping_address,
    warehouse = data.user.role === "WAREHOUSE",
    can = staff && !warehouse;
  const [saving, setSaving] = useState(false);
  const update = async (status: string, extra = {}) => {
    if (saving) return;
    setSaving(true);
    try {
      if (await run("orders/" + o._id, { status, ...extra }, "PUT")) M("");
    } finally {
      setSaving(false);
    }
  };
  const field = (label: string, k: string, type = "text") => (
    <Field {...{ label, k, type, d, set: D }} />
  );
  const list: Row[] =
    mode === "approve"
      ? o.returns?.at(-1)?.items || [{ sku: o.sku, qty: o.qty, kind: o.kind }]
      : o.items;
  function set(sku: string, patch: Row) {
    D({ ...d, lines: { ...d.lines, [sku]: { ...d.lines?.[sku], ...patch } } });
  }
  function show(k: string) {
    D(
      k === "tracking"
        ? {
            carrier: o.carrier || "",
            tracking: o.tracking || "",
            eta: o.eta || "",
            shipping_fee: o.shipping_fee,
          }
        : {},
    );
    M(k);
  }
  return (
    <details>
      <summary>
        {o.order_code} · {date(o.created_at)} ·{" "}
        {a?.receiver || o.buyer || "Tại quầy"} · {money(o.total_amount)}{" "}
        <b>{states[st]}</b> · {states[p]}{" "}
        {o.return_status === "pending" && " • Có yêu cầu"}
      </summary>
      <p>
        {a &&
          [a.phone, a.detail, a.district, a.province]
            .filter(Boolean)
            .join(", ")}{" "}
        {o.note}
      </p>
      {o.items.map((t: Row) => (
        <div key={t.sku} className="row between">
          <span>
            {t.product_name} · {t.sku} × {t.quantity}{" "}
            {t.returned ? "(trả " + t.returned + ")" : ""}
          </span>
          {money(t.subtotal)}
        </div>
      ))}
      <p>
        Phí giao {money(o.shipping_fee)} · Giảm {money(o.discount_amount)} ·{" "}
        {states[o.payment_method]} · {states[p]}
      </p>
      <p>
        {o.carrier} {o.tracking} {o.eta && " · Dự kiến " + date(o.eta)}{" "}
        {o.cancel_reason || o.failure_reason || o.payment_failure}
      </p>
      {!!o.pending_refund && <b>Chờ hoàn {money(o.pending_refund)}</b>}
      {!!o.due && <b>Cần thu {money(o.due)}</b>}
      {o.returns?.map((x: Row) => (
        <p key={x._id}>
          {x.reason} · {states[x.status]} ·{" "}
          {x.items
            .map(
              (t: Row) =>
                t.sku +
                " × " +
                t.qty +
                (t.kind === "exchange" ? " → " + t.replacement : " · trả") +
                (t.condition === "damaged" ? " (lỗi)" : ""),
            )
            .join(", ")}{" "}
          {x.reviewer}
        </p>
      ))}
      {o.settlements?.map((x: Row) => (
        <p key={x._id}>
          {states[x.action]} · {money(x.amount)} · {x.by} · {date(x.created_at)}
        </p>
      ))}
      <fieldset className="row wrap" disabled={saving} aria-busy={saving}>
        {can &&
          flow[st] &&
          ["unpaid", "transfer_pending", "failed"].includes(p) && (
            <>
              <button
                className="btn"
                onClick={() => confirm("Đã nhận tiền?") && update("paid")}
              >
                Đã nhận tiền
              </button>
              {p !== "failed" && (
                <button onClick={() => show("payment_failed")}>
                  Thanh toán thất bại
                </button>
              )}
            </>
          )}
        {can &&
          flow[st]
            ?.filter((k: string) => k !== "completed" || p === "paid")
            .map((k: string) => (
              <button
                className="btn"
                key={k}
                onClick={() => {
                  if (k === "delivery_failed") return show(k);
                  const note = prompt("Ghi chú đơn hàng", o.note || "");
                  if (note !== null) update(k, { note });
                }}
              >
                Chuyển → {states[k]}
              </button>
            ))}
        {can &&
          o.delivery !== "pickup" &&
          [
            "pending",
            "confirmed",
            "processing",
            "shipping",
            "delivery_failed",
          ].includes(st) && (
            <button className="outline" onClick={() => show("tracking")}>
              Vận chuyển
            </button>
          )}
        {!warehouse && ["pending", "confirmed", "processing"].includes(st) && (
          <button className="outline" onClick={() => show("cancelled")}>
            Hủy đơn
          </button>
        )}
        {can && o.return_status === "pending" && (
          <>
            <button className="btn" onClick={() => show("approve")}>
              Duyệt đổi trả
            </button>
            <button
              onClick={() => confirm("Từ chối yêu cầu?") && update("reject")}
            >
              Từ chối
            </button>
          </>
        )}
        {can && !!o.pending_refund && (
          <button
            className="btn"
            onClick={() =>
              confirm(
                "Đã chuyển trả " + money(o.pending_refund) + " cho khách?",
              ) && update("refund")
            }
          >
            Xác nhận hoàn tiền
          </button>
        )}
        {can && !!o.due && (
          <button
            className="btn"
            onClick={() =>
              confirm("Đã nhận " + money(o.due) + "?") && update("collect")
            }
          >
            Thu chênh lệch
          </button>
        )}
        {["completed", "partially_returned"].includes(st) &&
          o.return_status !== "pending" &&
          !o.pending_refund &&
          !o.due &&
          Date.now() -
            Date.parse(o.delivered_at || o.completed_at || o.created_at) <=
            604800000 && (
            <button className="outline" onClick={() => show("request")}>
              Yêu cầu đổi / trả
            </button>
          )}
        {can && <Bill o={o} />}
      </fieldset>
      {o.history?.map((x: Row, i: number) => (
        <div key={i}>
          <small>
            {new Date(x.at).toLocaleString("vi-VN")} · {x.by} ·{" "}
            {states[x.action] || x.action}{" "}
            {x.from && states[x.from] + " → " + states[x.to]}{" "}
            {x.old_payment !== x.new_payment &&
              states[x.old_payment] + " → " + states[x.new_payment]}{" "}
            {x.reason}
          </small>
        </div>
      ))}
      {mode && (
        <Modal title={states[mode] || mode} close={() => M("")}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              let { lines, ...body } = d;
              if (["request", "approve"].includes(mode))
                body.items = list
                  .map((t) => ({
                    sku: t.sku,
                    qty: t.qty || 0,
                    kind: t.kind || "return",
                    condition: t.condition || "good",
                    replacement: t.replacement || "",
                    ...lines?.[t.sku],
                  }))
                  .filter((t) => t.qty > 0);
              update(mode, body);
            }}
          >
            {mode === "tracking" ? (
              <>
                {field("Đơn vị vận chuyển", "carrier")}
                {field("Mã vận đơn", "tracking")}
                {field("Dự kiến giao", "eta", "date")}
                {p !== "paid" &&
                  field("Phí vận chuyển", "shipping_fee", "number")}
              </>
            ) : (
              mode !== "approve" && field("Lý do", "reason")
            )}
            {["request", "approve"].includes(mode) &&
              list.map((t) => {
                const line = d.lines?.[t.sku] || {},
                  max = t.quantity - (t.returned || 0);
                if (mode === "request" && !max) return null;
                return (
                  <div key={t.sku}>
                    <b>{t.sku}</b>
                    {mode === "request" ? (
                      <div className="formgrid">
                        <label>
                          Số lượng (tối đa {max})
                          <input
                            type="number"
                            min="0"
                            max={max}
                            value={line.qty ?? 0}
                            onChange={(e) =>
                              set(t.sku, { qty: +e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Yêu cầu
                          <select
                            value={line.kind || "return"}
                            onChange={(e) =>
                              set(t.sku, { kind: e.target.value })
                            }
                          >
                            <option value="return">Trả hàng</option>
                            <option value="exchange">Đổi hàng</option>
                          </select>
                        </label>
                      </div>
                    ) : (
                      <label>
                        Đã nhận × {t.qty}
                        <select
                          onChange={(e) =>
                            set(t.sku, { condition: e.target.value })
                          }
                        >
                          <option value="good">Còn nguyên vẹn</option>
                          <option value="damaged">Hàng lỗi</option>
                        </select>
                      </label>
                    )}
                    {(line.kind || t.kind) === "exchange" && (
                      <label>
                        Đổi sang
                        <select
                          required
                          value={line.replacement ?? t.replacement ?? ""}
                          onChange={(e) =>
                            set(t.sku, { replacement: e.target.value })
                          }
                        >
                          <option value="">Chọn SKU</option>
                          {data.products
                            .filter((x: Row) => x.status === "active")
                            .flatMap((x: Row) =>
                              x.variants.map((v: Row) => (
                                <option key={v._id} value={v.sku}>
                                  {v.sku} · {money(v.selling_price)} · còn{" "}
                                  {v.available}
                                </option>
                              )),
                            )}
                        </select>
                      </label>
                    )}
                  </div>
                );
              })}
            {mode === "approve" && (
              <label className="row">
                <input
                  style={{ width: 20 }}
                  type="checkbox"
                  onChange={(e) =>
                    D({ ...d, shop_fault: e.target.checked ? "yes" : "no" })
                  }
                />
                Lỗi cửa hàng, hoàn phí giao
              </label>
            )}
            <button className="btn">
              {saving
                ? "Đang lưu…"
                : mode === "approve"
                  ? "Xác nhận đã nhận hàng"
                  : "Xác nhận"}
            </button>
          </form>
        </Modal>
      )}
    </details>
  );
}
