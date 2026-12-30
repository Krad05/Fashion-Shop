"use client";
import { useState, useEffect } from "react";
import {
  api,
  day,
  states,
  orderStates,
  Row,
  str,
  money,
  Orders,
} from "./shared";
import { printArea } from "./pos";

export function financial(o: Row) {
  const valid =
    ["completed", "partially_returned", "returned"].includes(o.order_status) &&
    !["void", "failed", "unpaid"].includes(o.payment_status);
  if (!valid || (o.order_status === "returned" && !o.returns)) return [0, 0, 0];
  const revenue = o.total_amount + (o.extra_paid || 0) - (o.refund || 0);
  const cost =
    o.items.reduce(
      (s: number, t: Row) => s + (t.cost_price || 0) * t.quantity,
      0,
    ) -
    (o.returned_cost || 0) +
    (o.replacement_cost || 0);
  return [
    revenue,
    cost,
    revenue - cost - o.shipping_fee + (o.shipping_refund || 0),
  ];
}
export const titles: Row = {
  revenue: "Doanh thu",
  profit: "Lợi nhuận",
  summary: "Đơn hàng",
  sales: "Sản phẩm",
  stock: "Tồn kho",
  ledger: "Nhập xuất tồn",
  returns: "Đổi trả",
  staff: "Nhân viên",
};
export default function Reports({ data, vs, run }: any) {
  const wh = data.user.role === "WAREHOUSE";
  const [tab, T] = useState(wh ? "stock" : "revenue"),
    [from, A] = useState(""),
    [to, B] = useState(""),
    [state, S] = useState(""),
    [term, Q] = useState(""),
    [unit, U] = useState(10),
    [src, R] = useState("");
  const inventory = ["stock", "ledger"].includes(tab);
  const range = (x: string) => !!x && (!from || x >= from) && (!to || x <= to);
  const moment = (o: Row) =>
    day(tab === "summary" ? o.created_at : o.completed_at || o.created_at);
  const orders = data.orders.filter(
    (o: Row) => !state || o.order_status === state,
  );
  const rows = orders.filter((o: Row) => range(moment(o)));
  const sales = rows.filter((o: Row) =>
    ["completed", "partially_returned", "returned"].includes(o.order_status),
  );
  const groups = new Map<string, number[]>();
  function sum(k: string, ...nums: number[]) {
    const a = groups.get(k) || [];
    groups.set(
      k,
      nums.map((n, i) => (a[i] || 0) + n),
    );
  }
  let columns: string[] = [],
    values: any[][] = [];
  if (tab === "summary") {
    columns = ["Trạng thái", "Số đơn", "Giá trị đơn"];
    for (let o of rows)
      sum(states[o.order_status] || o.order_status, 1, o.total_amount);
  } else if (tab === "returns") {
    columns = [
      "Ngày",
      "Mã đơn",
      "Trạng thái",
      "Lý do",
      "SKU và số lượng",
      "Giá trị trả",
      "Giá trị đổi",
      "Đã hoàn trên đơn",
    ];
    for (let o of orders) {
      const requests =
        o.returns ||
        (o.return_status || o.order_status === "returned"
          ? [
              {
                created_at: o.updated_at || o.created_at,
                items: o.items,
                status: o.return_status || "returned",
                credit: o.refund || o.total_amount,
              },
            ]
          : []);
      for (let r of requests)
        if (range(day(r.created_at)))
          values.push([
            day(r.created_at),
            o.order_code,
            states[r.status],
            r.reason || o.reason || "",
            r.items
              .map((t: Row) => t.sku + " × " + (t.qty || t.quantity))
              .join(", "),
            r.credit || 0,
            r.extra || 0,
            o.refund || 0,
          ]);
    }
  } else if (inventory) {
    columns =
      tab === "stock"
        ? [
            "SKU",
            "Tên",
            "Thực tế",
            "Giữ",
            "Khả dụng",
            "Ngưỡng",
            "Lỗi",
            "Giá trị",
          ]
        : ["SKU", "Tên", "Tồn đầu", "Nhập", "Xuất", "Tồn cuối"];
    for (let v of vs) {
      if (tab === "stock")
        values.push([
          v.sku,
          v.name,
          v.quantity,
          v.quantity - v.available,
          v.available,
          v.min_stock,
          v.damaged || 0,
          v.quantity * v.cost_price,
        ]);
      else {
        let end = v.quantity,
          plus = 0,
          minus = 0;
        for (let m of data.stock_movements)
          if (m.variant_id === v._id) {
            const dt = day(m.created_at);
            if (to && dt > to) end -= m.quantity_change;
            else if (range(dt)) {
              plus += Math.max(0, m.quantity_change);
              minus += Math.max(0, -m.quantity_change);
            }
          }
        values.push([v.sku, v.name, end - plus + minus, plus, minus, end]);
      }
    }
  } else if (tab === "sales") {
    columns = ["Tên sản phẩm", "Số bán ròng", "Doanh thu hàng"];
    for (const x of data.products) sum(x.name, 0, 0);
    for (const o of sales) {
      if (o.order_status === "returned" && !o.returns) continue;
      for (const t of o.items)
        sum(
          t.product_name,
          t.quantity - (t.returned || 0),
          Math.round(
            (t.subtotal -
              (t.line_discount ??
                (o.promotion_id || !o.subtotal
                  ? 0
                  : (((o.discount_amount || 0) - (o.shipping_discount || 0)) *
                      t.subtotal) /
                    o.subtotal))) *
              (1 - (t.returned || 0) / t.quantity),
          ),
        );
      for (const r of o.returns || [])
        if (r.status === "approved")
          for (const t of r.items)
            if (t.replacement_name)
              sum(t.replacement_name, t.qty, t.qty * t.replacement_price);
    }
  } else {
    columns = [
      tab === "staff" ? "Nhân viên" : "Kỳ",
      "Số đơn",
      "Doanh thu",
      "Giá vốn",
      "Lợi nhuận gộp",
    ];
    for (const o of sales)
      if (tab !== "staff" || o.channel === "pos")
        sum(
          tab === "staff" ? o.seller || o.created_by : moment(o).slice(0, unit),
          1,
          ...financial(o),
        );
  }
  if (groups.size)
    values = Array.from(groups, ([k, v]) => [k, ...v]).sort((a, b) =>
      tab === "sales"
        ? Number(b[1]) - Number(a[1])
        : String(a[0]).localeCompare(String(b[0])),
    );
  values = values.filter((v) => str(v).includes(str(term)));
  const idx = (
    {
      summary: 1,
      revenue: 2,
      profit: 4,
      staff: 2,
      sales: 1,
      stock: 7,
      ledger: 5,
      returns: 5,
    } as Row
  )[tab];
  const max = Math.max(1, ...values.map((x) => Math.abs(x[idx])));
  const total = values.reduce((n, x) => n + x[idx], 0);
  async function excel() {
    const { Workbook } = await import("exceljs");
    const book = new Workbook(),
      sheet = book.addWorksheet(titles[tab]);
    sheet.addRow(columns);
    sheet.addRows(values);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet
      .getRow(1)
      .eachCell(
        (c) =>
          (c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF18345D" },
          }),
      );
    sheet.columns.forEach((c) => {
      c.width = 26;
      c.numFmt = "#,##0";
    });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    const blob = new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = tab + ".xlsx";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  const sources =
    tab === "returns"
      ? orders.filter((o: Row) => values.some((v) => v[1] === o.order_code))
      : tab === "summary"
        ? rows
        : tab === "staff"
          ? sales.filter((o: Row) => o.channel === "pos")
          : sales;
  return (
    <section className="stack">
      <div className="row wrap">
        {Object.keys(titles)
          .filter((k) => !wh || ["stock", "ledger"].includes(k))
          .map((k) => (
            <button
              key={k}
              className={tab === k ? "btn" : "outline"}
              onClick={() => {
                T(k);
                Q("");
                R("");
                S("");
              }}
            >
              {titles[k]}
            </button>
          ))}
      </div>
      <div className="row wrap">
        {tab !== "stock" && (
          <>
            <label>
              Từ ngày
              <input
                type="date"
                value={from}
                onChange={(e) => A(e.target.value)}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={to}
                onChange={(e) => B(e.target.value)}
              />
            </label>
          </>
        )}
        {!inventory && (
          <label>
            Trạng thái
            <select value={state} onChange={(e) => S(e.target.value)}>
              <option value="">Tất cả</option>
              {orderStates.map((k) => (
                <option key={k} value={k}>
                  {states[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        {["profit", "revenue"].includes(tab) && (
          <label>
            Nhóm theo
            <select value={unit} onChange={(e) => U(+e.target.value)}>
              <option value="10">Ngày</option>
              <option value="7">Tháng</option>
              <option value="4">Năm</option>
            </select>
          </label>
        )}
        <label>
          Tìm trong bảng
          <input value={term} onChange={(e) => Q(e.target.value)} />
        </label>
        <button className="outline" disabled={!values.length} onClick={excel}>
          Xuất Excel
        </button>
        <button className="btn" onClick={() => printArea("report", "A4")}>
          In / lưu PDF
        </button>
      </div>
      <div id="report">
        <h3>
          Fashion Shop · {titles[tab]} ·{" "}
          {tab === "stock"
            ? "Hiện tại"
            : (from || "Đầu kỳ") + " → " + (to || "Hiện tại")}{" "}
          {states[state]}
        </h3>
        <p>
          {columns[idx]} · {total.toLocaleString("vi-VN")}{" "}
          {["summary", "sales", "ledger"].includes(tab) ? "" : "₫"}
        </p>
        {!values.length && <p>Không có dữ liệu</p>}
        {values.slice(0, 10).map((x, i) => (
          <div className="bar" key={i}>
            <span>{String(x[0]).slice(0, 13)}</span>
            <i
              style={{
                width: (100 * Math.abs(x[idx])) / max + "%",
                background: x[idx] < 0 ? "#c65a48" : undefined,
              }}
            />
            {x[idx].toLocaleString("vi-VN")}
          </div>
        ))}
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr key={i}>
                  {v.map((n, j) => (
                    <td key={j}>
                      {typeof n === "number" ? n.toLocaleString("vi-VN") : n}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {!inventory && (
        <details>
          <summary>Xem đơn nguồn ({sources.length})</summary>
          <input
            placeholder="Mã đơn hoặc SKU"
            value={src}
            onChange={(e) => R(e.target.value)}
          />
          <Orders data={{ ...data, orders: sources }} run={run} q={src} staff />
        </details>
      )}
    </section>
  );
}
export function Backups({ notify }: any) {
  const [list, L] = useState<string[]>([]),
    [busy, B] = useState(false);
  useEffect(() => {
    api("backups")
      .then(L)
      .catch((e) => notify(e.message));
  }, []);
  async function execute(name = "") {
    const confirm = name
      ? prompt(
          "Phục hồi " +
            name +
            " sẽ chuyển sang dữ liệu đã chọn và đăng xuất mọi phiên. Nhập KHOI PHUC để xác nhận.",
        )
      : "";
    if (name && confirm !== "KHOI PHUC") return;
    B(true);
    try {
      L(
        await api("backups", {
          name,
          action: name ? "restore" : "manual",
          confirm,
        }),
      );
      if (name) {
        delete localStorage.token;
        location.reload();
      } else notify("Đã sao lưu");
    } catch (e: any) {
      notify(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <section className="stack">
      <p>
        Tự sao lưu lúc 00:00 giờ Việt Nam và khi khởi động. Giữ 30 bản gần nhất.
      </p>
      <button disabled={busy} className="btn" onClick={() => execute()}>
        Sao lưu ngay
      </button>
      {list.map((k) => (
        <div key={k} className="row between wrap">
          {k}
          <button
            disabled={busy}
            className="outline"
            onClick={() => execute(k)}
          >
            Khôi phục
          </button>
        </div>
      ))}
    </section>
  );
}
