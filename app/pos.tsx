"use client";
import { useState, useRef, useEffect } from "react";
import { Row, api, money, states, str } from "./shared";

export function printArea(id: string, paper: string) {
  const src = document.getElementById(id);
  if (!src) return;
  const win = window.open("", "_blank");
  if (!win) return alert("Cho phép mở cửa sổ để in.");
  win.document.title = "Fashion Shop";
  const style = win.document.createElement("style");
  style.textContent =
    "@page{size:" +
    (paper === "A4" ? "A4" : "auto") +
    ";margin:" +
    (paper === "A4" ? "12mm" : "3mm") +
    "}body{margin:auto;max-width:" +
    (paper === "A4" ? "100%" : "72mm") +
    ";font:12px/1.6 Arial;color:black;overflow-wrap:anywhere}p{break-inside:avoid} table{width:100%;font-size:11px;border-collapse:collapse}th,td{padding:4px;border-bottom:1px solid #aaa;text-align:left;overflow-wrap:anywhere}button,input,select{display:none}h2{text-align:center}tr{break-inside:avoid}";
  win.document.head.append(style);
  const node = src.cloneNode(true) as HTMLElement;
  node.removeAttribute("hidden");
  win.document.body.append(node);
  win.focus();
  win.print();
}
export function Bill({ o }: any) {
  return (
    <>
      <button onClick={() => printArea(o._id, "80")}>In K80</button>
      <button onClick={() => printArea(o._id, "A4")}>In A4</button>
      <section hidden id={o._id}>
        <h2>FASHION SHOP</h2>
        <b>HÓA ĐƠN {o.order_code}</b>
        <p>
          {new Date(o.created_at).toLocaleString("vi-VN")} · {o.seller}
        </p>
        <p>
          {o.buyer || o.shipping_address?.receiver || "Khách lẻ"} ·{" "}
          {states[o.payment_method]}
        </p>
        {o.items.map((l: Row) => (
          <p key={l.sku}>
            {l.product_name} · {l.sku} · {l.color} / {l.size}
            <br />
            {l.quantity} × {money(l.unit_price)} = {money(l.subtotal)}
          </p>
        ))}
        <hr />
        Tạm tính {money(o.subtotal)}
        <br />
        Giảm {o.promotion_code || ""} {money(o.discount_amount)} · Phí{" "}
        {money(o.shipping_fee)}
        <h3>Tổng cộng {money(o.total_amount)}</h3>
        {o.cash != null && (
          <p>
            Đã nhận {money(o.cash)} · Tiền thừa {money(o.change)}
          </p>
        )}
        {states[o.payment_status]}
        <p>Cảm ơn bạn đã mua hàng!</p>
      </section>
    </>
  );
}
export default function Pos({ data, vs, run, notify, finish }: any) {
  const [id, setId] = useState(""),
    [sku, K] = useState(""),
    [phone, P] = useState(""),
    [quote, Q] = useState<Row>({}),
    [cash, C] = useState(""),
    [busy, B] = useState(false);
  const drafts: Row[] = data.drafts || [],
    d = drafts.find((x) => x._id === id) || drafts[0];
  const variants = vs.filter(
    (x: Row) =>
      x.status === "active" &&
      !data.categories.some(
        (c: Row) => c._id === x.category_id && c.status !== "active",
      ),
  );
  const get = (i: string) => vs.find((x: Row) => x._id === i) || {};
  const items: Row[] = d?.items || [];
  function switchTo(i: string) {
    setId(i);
    K("");
    P("");
    Q({});
    C("");
  }
  async function save(changes: Row = {}, create = false) {
    if (busy) return;
    B(true);
    try {
      const r = await run("drafts", {
        ...(!create ? d : {}),
        status: "draft",
        ...changes,
      });
      if (r) switchTo(r._id);
    } finally {
      B(false);
    }
  }
  const scanner = useRef<HTMLInputElement>(null),
    refocus = useRef(false);
  useEffect(() => {
    if (!busy && refocus.current) {
      scanner.current?.focus();
      refocus.current = false;
    }
  }, [busy]);
  function scan() {
    const v = variants.find(
      (x: Row) =>
        sku.trim() &&
        (x.sku === sku.trim().toUpperCase() ||
          x.barcode?.toUpperCase() === sku.trim().toUpperCase()),
    );
    if (!v) {
      scanner.current?.select();
      return notify("Không tìm thấy SKU");
    }
    const t = items.find((x) => x.variant_id === v._id);
    if ((t?.quantity || 0) >= v.available) return notify("Vượt tồn khả dụng");
    refocus.current = true;
    save({
      items: t
        ? items.map((x) => (x === t ? { ...x, quantity: x.quantity + 1 } : x))
        : [...items, { variant_id: v._id, quantity: 1 }],
    });
  }
  async function preview() {
    B(true);
    try {
      Q((await run("quote", { ...d, channel: "pos" })) || {});
    } finally {
      B(false);
    }
  }
  async function pay() {
    if (!confirm("Đã nhận đủ tiền?")) return;
    B(true);
    try {
      const o = await run("orders", {
        ...d,
        draft_id: d._id,
        channel: "pos",
        cash: Number(cash),
        payment_method: d.payment_method || "cash",
        expected: quote.total_amount,
      });
      if (o) finish(o.order_code);
      else Q({});
    } finally {
      B(false);
    }
  }
  const buyer = data.customers.find((c: Row) => c._id === d?.customer_id);
  const total = items.reduce(
    (s, l) => s + get(l.variant_id).selling_price * l.quantity,
    0,
  );
  const isCash = d?.payment_method !== "bank_transfer";
  return (
    <section className="stack">
      <div className="row wrap">
        <button className="btn" disabled={busy} onClick={() => save({}, true)}>
          + Hóa đơn mới
        </button>
        {drafts.map((x) => (
          <button
            className={d === x ? "btn" : "outline"}
            key={x._id}
            disabled={busy}
            onClick={() => switchTo(x._id)}
          >
            {x.code} · {x.items.length}
            {x.status === "failed" ? " · Chờ" : ""}
          </button>
        ))}
      </div>
      {!d ? (
        <p>Tạo hóa đơn để quét SKU. Hàng chỉ trừ khi đã thu tiền.</p>
      ) : (
        <fieldset disabled={busy} className="stack" key={d._id}>
          <div className="row between wrap">
            <strong>
              {d.code} · {buyer?.full_name || "Khách lẻ"}
            </strong>
            <button
              onClick={() =>
                confirm("Bỏ hóa đơn tạm?") && save({ status: "discarded" })
              }
            >
              Bỏ hóa đơn
            </button>
          </div>
          {d.status === "failed" && <p>Chờ thanh toán · {d.reason}</p>}
          <div className="row">
            <input
              placeholder="Tìm tên hoặc điện thoại"
              value={phone}
              onChange={(e) => P(e.target.value)}
            />
            <select
              aria-label="Khách hàng"
              value={d.customer_id || ""}
              onChange={(e) => save({ customer_id: e.target.value })}
            >
              <option value="">Khách lẻ</option>
              {data.customers
                .filter(
                  (x: Row) =>
                    d.customer_id === x._id ||
                    str([x.phone, x.full_name]).includes(str(phone)),
                )
                .map((x: Row) => (
                  <option value={x._id} key={x._id}>
                    {x.full_name} · {x.phone}
                  </option>
                ))}
            </select>
          </div>
          <div className="row">
            <input
              ref={scanner}
              autoFocus
              placeholder="Quét mã vạch hoặc nhập SKU"
              list="skus"
              value={sku}
              onChange={(e) => K(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") scan();
              }}
            />
            <button className="btn" onClick={scan}>
              Thêm
            </button>
          </div>
          <datalist id="skus">
            {variants.map((v: Row) => (
              <option key={v._id} value={v.sku}>
                {v.name} · {money(v.selling_price)} · còn {v.available}
              </option>
            ))}
          </datalist>
          {items.map((t) => {
            let v = get(t.variant_id);
            return (
              <div key={t.variant_id} className="row wrap">
                <span className="grow">
                  {v.name} · {v.sku}
                  <br />
                  {money(v.selling_price)} · còn {v.available}
                </span>
                <button
                  className="outline"
                  disabled={t.quantity === 1}
                  onClick={() =>
                    save({
                      items: items.map((l) =>
                        l === t ? { ...t, quantity: t.quantity - 1 } : l,
                      ),
                    })
                  }
                >
                  −
                </button>
                <button
                  title="Nhập số lượng"
                  onClick={() => {
                    const q = Number(prompt("Số lượng", t.quantity));
                    if (q > 0 && q <= v.available && Number.isInteger(q))
                      save({
                        items: items.map((l) =>
                          l === t ? { ...t, quantity: q } : l,
                        ),
                      });
                  }}
                >
                  {t.quantity}
                </button>
                <button
                  className="outline"
                  disabled={t.quantity >= v.available}
                  onClick={() =>
                    save({
                      items: items.map((l) =>
                        l === t ? { ...t, quantity: t.quantity + 1 } : l,
                      ),
                    })
                  }
                >
                  +
                </button>
                {money(v.selling_price * t.quantity)}
                <button
                  onClick={() => save({ items: items.filter((x) => x !== t) })}
                >
                  Xóa
                </button>
              </div>
            );
          })}
          <div className="row">
            <label className="grow">
              Mã giảm giá
              <select
                value={d.promotion_code || ""}
                onChange={(e) => save({ promotion_code: e.target.value })}
              >
                <option value="">Không dùng</option>
                {data.promotions
                  .filter(
                    (m: Row) =>
                      m.status === "active" &&
                      m.channel !== "online" &&
                      m.type !== "shipping" &&
                      m.used_count < m.usage_limit &&
                      Date.parse(m.starts_at) <= Date.now() &&
                      Date.parse(m.ends_at) > Date.now(),
                  )
                  .map((m: Row) => (
                    <option key={m.code} value={m.code}>
                      {m.code} · {m.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="grow">
              Thanh toán
              <select
                value={d.payment_method || "cash"}
                onChange={(e) => save({ payment_method: e.target.value })}
              >
                <option value="cash">Tiền mặt</option>
                <option value="bank_transfer">Chuyển khoản</option>
              </select>
            </label>
          </div>
          <button
            onClick={() => {
              const note = prompt("Ghi chú", d.note);
              if (note !== null) save({ note });
            }}
          >
            Ghi chú · {d.note || "Thêm"}
          </button>
          <h2>{money(quote.total_amount ?? total)}</h2>
          {!quote._id ? (
            <button className="btn" disabled={!items.length} onClick={preview}>
              Kiểm tra tổng tiền
            </button>
          ) : (
            <>
              <p>Giảm {money(quote.discount_amount)}</p>
              {isCash && (
                <>
                  <label>
                    Tiền khách đưa
                    <input
                      type="number"
                      min={0}
                      value={cash}
                      onChange={(e) => C(e.target.value)}
                    />
                  </label>
                  <b>
                    {+cash >= quote.total_amount ? "Tiền thừa " : "Còn thiếu "}
                    {money(Math.abs(+cash - quote.total_amount))}
                  </b>
                </>
              )}
              <div className="row wrap">
                <button
                  className="outline"
                  onClick={() => {
                    let reason = prompt("Lý do thanh toán thất bại");
                    if (reason) save({ status: "failed", reason });
                  }}
                >
                  Thanh toán thất bại
                </button>
                <button
                  className="btn"
                  disabled={
                    isCash &&
                    (+cash < quote.total_amount || !Number.isSafeInteger(+cash))
                  }
                  onClick={pay}
                >
                  Xác nhận thanh toán
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
