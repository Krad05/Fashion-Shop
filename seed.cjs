const { MongoClient, ObjectId } = require("mongodb");

const URI = "mongodb://127.0.0.1:27028/?replicaSet=fashion";
const DB_NAME =
  process.env.FASHION_TEST === "1" ? "fashion_test" : "fashion_shop";
const NOW = new Date();
const COLLECTIONS = [
  "roles",
  "users",
  "customers",
  "categories",
  "brands",
  "products",
  "product_variants",
  "suppliers",
  "purchase_orders",
  "inventory",
  "stock_movements",
  "promotions",
  "orders",
  "payments",
  "audit_logs",
];

const oid = () => new ObjectId();
const id = () => new ObjectId();
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000);
const money = (n) => Math.round(n);

const roles = [
  {
    _id: id(),
    code: "ADMIN",
    name: "Quản trị viên",
    permissions: ["*"],
    description: "Quản lý toàn bộ hệ thống.",
  },
  {
    _id: id(),
    code: "MANAGER",
    name: "Quản lý",
    permissions: [
      "dashboard.read",
      "products.*",
      "inventory.*",
      "orders.*",
      "purchases.*",
      "reports.read",
      "staff.read",
    ],
    description: "Quản lý hoạt động cửa hàng và xem báo cáo.",
  },
  {
    _id: id(),
    code: "SALES",
    name: "Nhân viên bán hàng",
    permissions: [
      "products.read",
      "orders.create",
      "orders.read",
      "orders.update",
      "customers.*",
    ],
    description: "Tư vấn và xử lý đơn hàng.",
  },
  {
    _id: id(),
    code: "WAREHOUSE",
    name: "Nhân viên kho",
    permissions: [
      "products.read",
      "inventory.*",
      "purchases.read",
      "purchases.receive",
    ],
    description: "Nhập, xuất và kiểm kê kho.",
  },
  {
    _id: id(),
    code: "ACCOUNTANT",
    name: "Kế toán",
    permissions: ["orders.read", "payments.*", "reports.read"],
    description: "Theo dõi thanh toán và doanh thu.",
  },
  {
    _id: id(),
    code: "CUSTOMER",
    name: "Khách hàng",
    permissions: ["profile.*", "orders.self.read", "orders.self.create"],
    description: "Tài khoản mua hàng.",
  },
];
const roleByCode = Object.fromEntries(roles.map((r) => [r.code, r._id]));

const users = [
  ["admin@fashion.vn", "Admin Demo", "ADMIN"],
  ["manager@fashion.vn", "Trần Minh Anh", "MANAGER"],
  ["sales01@fashion.vn", "Nguyễn Hoàng Nam", "SALES"],
  ["sales02@fashion.vn", "Lê Ngọc Mai", "SALES"],
  ["warehouse@fashion.vn", "Phạm Quốc Bảo", "WAREHOUSE"],
  ["accountant@fashion.vn", "Võ Thu Hà", "ACCOUNTANT"],
].map(([email, full_name, role]) => ({
  _id: id(),
  email,
  full_name,
  phone: "0900000000",
  password_hash: "$2b$10$DEMO_HASH_REPLACE_BEFORE_REAL_USE",
  role_id: roleByCode[role],
  status: "active",
  is_demo_account: true,
  created_at: daysAgo(90),
  updated_at: daysAgo(2),
}));

const customers = Array.from({ length: 20 }, (_, i) => ({
  _id: id(),
  customer_code: `CUS${String(i + 1).padStart(4, "0")}`,
  full_name: [
    "Nguyễn Minh Khang",
    "Trần Gia Hân",
    "Lê Hoàng Phúc",
    "Phạm Ngọc Ánh",
    "Võ Thanh Tùng",
    "Đặng Khánh Linh",
    "Bùi Đức Anh",
    "Đỗ Thảo Vy",
    "Hồ Nhật Nam",
    "Ngô Bảo Trân",
    "Dương Quốc Huy",
    "Lý Minh Châu",
    "Phan Tuấn Kiệt",
    "Mai Hà My",
    "Cao Thành Đạt",
    "Huỳnh Yến Nhi",
    "Trịnh Anh Tú",
    "Tạ Quỳnh Như",
    "Vũ Gia Bảo",
    "Đinh Mỹ Duyên",
  ][i],
  email: `customer${i + 1}@example.com`,
  phone: `0912${String(100000 + i).slice(-6)}`,
  gender: ["male", "female", "unspecified"][i % 3],
  date_of_birth: new Date(1995 + (i % 9), i % 12, 5 + (i % 20)),
  addresses: [
    {
      label: "Nhà riêng",
      receiver: `Khách hàng ${i + 1}`,
      phone: `0912${String(100000 + i).slice(-6)}`,
      province: ["TP. Hồ Chí Minh", "Đồng Tháp", "Hà Nội", "Cần Thơ"][i % 4],
      district: ["Quận 1", "TP. Mỹ Tho", "Cầu Giấy", "Ninh Kiều"][i % 4],
      detail: `${10 + i} Đường Demo ${i + 1}`,
      is_default: true,
    },
  ],
  status: "active",
  created_at: daysAgo(60 - i),
  updated_at: daysAgo(i % 7),
}));

const categories = [
  ["CAT001", "Áo thun", "ao-thun"],
  ["CAT002", "Áo sơ mi", "ao-so-mi"],
  ["CAT003", "Áo khoác", "ao-khoac"],
  ["CAT004", "Hoodie & Sweater", "hoodie-sweater"],
  ["CAT005", "Quần dài", "quan-dai"],
  ["CAT006", "Quần short", "quan-short"],
  ["CAT007", "Quần jean", "quan-jean"],
  ["CAT008", "Phụ kiện", "phu-kien"],
].map(([code, name, slug], i) => ({
  _id: id(),
  code,
  name,
  slug,
  description: `Danh mục ${name} của Fashion Shop.`,
  status: "active",
  sort_order: i + 1,
}));

const brands = [
  {
    _id: id(),
    code: "BRD001",
    name: "Fashion Shop",
    slug: "forme",
    description: "Thương hiệu thời trang unisex riêng (tên mẫu, có thể đổi).",
    origin: "Vietnam",
    is_own_brand: true,
    status: "active",
  },
];

const productsRaw = [
  [
    "Áo thun Boxy Core",
    "AT-CORE",
    "CAT001",
    189000,
    89000,
    "Áo thun cotton form boxy, dễ phối đồ.",
  ],
  [
    "Áo thun Graphic 01",
    "AT-GR01",
    "CAT001",
    229000,
    108000,
    "Áo thun in graphic tối giản.",
  ],
  [
    "Áo thun Heavyweight",
    "AT-HW",
    "CAT001",
    259000,
    125000,
    "Vải dày dặn, form rộng unisex.",
  ],
  [
    "Sơ mi Oxford Relax",
    "SM-OX",
    "CAT002",
    329000,
    165000,
    "Sơ mi Oxford form relaxed.",
  ],
  [
    "Sơ mi Stripe Daily",
    "SM-ST",
    "CAT002",
    349000,
    178000,
    "Sơ mi sọc mặc hằng ngày.",
  ],
  [
    "Áo khoác Coach",
    "AK-CO",
    "CAT003",
    459000,
    235000,
    "Áo khoác coach chống gió nhẹ.",
  ],
  [
    "Áo khoác Denim",
    "AK-DE",
    "CAT003",
    599000,
    315000,
    "Áo khoác denim form rộng.",
  ],
  [
    "Hoodie Essential",
    "HD-ES",
    "CAT004",
    429000,
    218000,
    "Hoodie nỉ bông mềm.",
  ],
  [
    "Sweater Minimal",
    "SW-MI",
    "CAT004",
    389000,
    195000,
    "Sweater cổ tròn tối giản.",
  ],
  [
    "Quần ống rộng",
    "QD-WD",
    "CAT005",
    399000,
    205000,
    "Quần dài ống rộng unisex.",
  ],
  [
    "Quần Cargo Utility",
    "QD-CA",
    "CAT005",
    469000,
    245000,
    "Quần cargo nhiều túi.",
  ],
  [
    "Quần tây Relax",
    "QD-TR",
    "CAT005",
    429000,
    220000,
    "Quần tây form relaxed.",
  ],
  ["Quần short Basic", "QS-BA", "CAT006", 249000, 118000, "Quần short cotton."],
  [
    "Quần short Nylon",
    "QS-NY",
    "CAT006",
    289000,
    142000,
    "Quần short nylon nhẹ.",
  ],
  [
    "Quần jean Straight",
    "QJ-ST",
    "CAT007",
    499000,
    260000,
    "Quần jean ống đứng.",
  ],
  ["Quần jean Wide", "QJ-WD", "CAT007", 529000, 278000, "Quần jean ống rộng."],
  [
    "Túi tote Canvas",
    "PK-TT",
    "CAT008",
    129000,
    52000,
    "Túi tote canvas tiện dụng.",
  ],
  [
    "Nón lưỡi trai Logo",
    "PK-NL",
    "CAT008",
    159000,
    68000,
    "Nón lưỡi trai thêu logo.",
  ],
];
const categoryByCode = Object.fromEntries(
  categories.map((c) => [c.code, c._id]),
);
const brandId = brands[0]._id;
const products = productsRaw.map(
  ([name, sku, cat, price, cost, description], i) => ({
    _id: id(),
    product_code: `PRD${String(i + 1).padStart(4, "0")}`,
    name,
    slug: name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    base_sku: sku,
    category_id: categoryByCode[cat],
    brand_id: brandId,
    description,
    material: ["Cotton 100%", "Cotton blend", "Polyester", "Denim"][i % 4],
    gender: "unisex",
    status: "active",
    tags: ["unisex", "forme", "new-arrival"],
    images: [
      `/images/products/${sku.toLowerCase()}-1.jpg`,
      `/images/products/${sku.toLowerCase()}-2.jpg`,
    ],
    price_from: price,
    price_to: price,
    created_at: daysAgo(45 - i),
    updated_at: daysAgo(i % 5),
    _demo_cost_price: cost,
  }),
);

const colorDefs = [
  { name: "Đen", code: "BLACK" },
  { name: "Trắng", code: "WHITE" },
  { name: "Xám", code: "GREY" },
  { name: "Be", code: "BEIGE" },
];
const sizeDefs = ["S", "M", "L", "XL"];
const variants = [];
products.forEach((p, pi) => {
  const cost = productsRaw[pi][4];
  const price = productsRaw[pi][3];
  colorDefs.slice(0, pi % 2 === 0 ? 3 : 2).forEach((color, ci) => {
    sizeDefs.forEach((size, si) => {
      variants.push({
        _id: id(),
        product_id: p._id,
        sku: `${p.base_sku}-${color.code}-${size}`,
        barcode: `893850${String(pi + 1).padStart(3, "0")}${String(ci + 1)}${String(si + 1)}`,
        color: color.name,
        color_code: color.code,
        size,
        cost_price: cost,
        selling_price: price,
        status: "active",
        created_at: daysAgo(40 - pi),
      });
    });
  });
});
products.forEach((p) => {
  delete p._demo_cost_price;
});

const suppliers = Array.from({ length: 5 }, (_, i) => ({
  _id: id(),
  supplier_code: `SUP${String(i + 1).padStart(3, "0")}`,
  name: [
    "Xưởng May An Phú",
    "Công ty Dệt May Minh Long",
    "Phụ liệu Thành Công",
    "Xưởng Denim Việt",
    "Nhà cung cấp Phụ kiện 5",
  ][i],
  contact_name: [
    "Nguyễn Văn Bình",
    "Trần Thị Lan",
    "Lê Quốc Hưng",
    "Phạm Minh Đức",
    "Võ Ngọc Hà",
  ][i],
  phone: `02838${String(10000 + i)}`,
  email: `supplier${i + 1}@example.com`,
  address: {
    province: ["TP. Hồ Chí Minh", "Bình Dương", "Đồng Nai"][i % 3],
    detail: `${20 + i} Đường Công Nghiệp`,
  },
  status: "active",
  created_at: daysAgo(180),
}));

const inventory = variants.map((v, i) => {
  const quantity = 12 + ((i * 7) % 49);
  const reserved = i % 9 === 0 ? 2 : 0;
  return {
    _id: id(),
    variant_id: v._id,
    quantity,
    reserved_quantity: reserved,
    available_quantity: quantity - reserved,
    min_stock: 8 + (i % 5),
    location_code: `K${1 + (i % 3)}-A${1 + (i % 6)}-S${1 + (i % 4)}`,
    updated_at: daysAgo(i % 10),
  };
});
const inventoryByVariant = Object.fromEntries(
  inventory.map((x) => [x.variant_id.toString(), x]),
);

const purchaseOrders = Array.from({ length: 8 }, (_, i) => {
  const supplier = suppliers[i % suppliers.length];
  const chosen = variants.slice(i * 3, i * 3 + 3);
  const items = chosen.map((v, j) => ({
    variant_id: v._id,
    sku: v.sku,
    quantity: 20 + j * 5,
    unit_cost: v.cost_price,
    subtotal: (20 + j * 5) * v.cost_price,
  }));
  return {
    _id: id(),
    purchase_order_code: `PO${String(i + 1).padStart(4, "0")}`,
    supplier_id: supplier._id,
    created_by: users[1]._id,
    items,
    total_amount: items.reduce((s, x) => s + x.subtotal, 0),
    status: i < 6 ? "received" : "pending",
    ordered_at: daysAgo(35 - i * 3),
    received_at: i < 6 ? daysAgo(33 - i * 3) : null,
    note: "Phiếu nhập demo phục vụ kiểm thử.",
  };
});

const stockMovements = [];
purchaseOrders
  .filter((p) => p.status === "received")
  .forEach((po) => {
    po.items.forEach((item) =>
      stockMovements.push({
        _id: id(),
        movement_code: `IN-${po.purchase_order_code}-${item.sku}`,
        variant_id: item.variant_id,
        movement_type: "purchase_in",
        quantity_change: item.quantity,
        reference_type: "purchase_order",
        reference_id: po._id,
        note: "Nhập hàng từ nhà cung cấp.",
        created_by: users[4]._id,
        created_at: po.received_at,
      }),
    );
  });
variants.slice(0, 12).forEach((v, i) =>
  stockMovements.push({
    _id: id(),
    movement_code: `ADJ-${String(i + 1).padStart(4, "0")}`,
    variant_id: v._id,
    movement_type: "adjustment",
    quantity_change: i % 2 === 0 ? 2 : -1,
    reference_type: "stocktake",
    reference_id: null,
    note: "Điều chỉnh tồn kho demo.",
    created_by: users[4]._id,
    created_at: daysAgo(12 - i),
  }),
);

// Opening balances make the inventory snapshot reconcilable with movement history.
variants.forEach((v, i) =>
  stockMovements.push({
    _id: id(),
    movement_code: `OPEN-${String(i + 1).padStart(4, "0")}`,
    variant_id: v._id,
    movement_type: "opening_balance",
    quantity_change: 10,
    reference_type: "initial_setup",
    reference_id: null,
    note: "Số dư tồn kho đầu kỳ demo.",
    created_by: users[4]._id,
    created_at: daysAgo(60),
  }),
);
const movementTotals = new Map();
stockMovements.forEach((m) => {
  const key = m.variant_id.toString();
  movementTotals.set(key, (movementTotals.get(key) || 0) + m.quantity_change);
});
inventory.forEach((inv) => {
  inv.quantity = movementTotals.get(inv.variant_id.toString()) || 0;
  inv.available_quantity = inv.quantity - inv.reserved_quantity;
});

const promotions = [
  {
    _id: id(),
    code: "WELCOME10",
    name: "Ưu đãi khách hàng mới",
    type: "percentage",
    value: 10,
    min_order_value: 300000,
    max_discount: 50000,
    usage_limit: 500,
    used_count: 12,
    starts_at: daysAgo(10),
    ends_at: new Date(NOW.getTime() + 20 * 86400000),
    status: "active",
  },
  {
    _id: id(),
    code: "FORME500",
    name: "Giảm 50.000đ đơn từ 700.000đ",
    type: "fixed_amount",
    value: 50000,
    min_order_value: 700000,
    max_discount: 50000,
    usage_limit: 200,
    used_count: 8,
    starts_at: daysAgo(5),
    ends_at: new Date(NOW.getTime() + 15 * 86400000),
    status: "active",
  },
  {
    _id: id(),
    code: "FREESHIP",
    name: "Hỗ trợ phí vận chuyển",
    type: "shipping",
    value: 30000,
    min_order_value: 250000,
    max_discount: 30000,
    usage_limit: 300,
    used_count: 25,
    starts_at: daysAgo(20),
    ends_at: new Date(NOW.getTime() + 10 * 86400000),
    status: "active",
  },
  {
    _id: id(),
    code: "OLD15",
    name: "Ưu đãi mùa trước",
    type: "percentage",
    value: 15,
    min_order_value: 400000,
    max_discount: 80000,
    usage_limit: 100,
    used_count: 100,
    starts_at: daysAgo(90),
    ends_at: daysAgo(30),
    status: "expired",
  },
];

const orderStatuses = [
  "pending",
  "confirmed",
  "processing",
  "shipping",
  "completed",
  "cancelled",
  "returned",
];
const paymentStatuses = [
  "unpaid",
  "paid",
  "paid",
  "paid",
  "paid",
  "unpaid",
  "refunded",
];
const orders = Array.from({ length: 50 }, (_, i) => {
  const customer = customers[i % customers.length];
  const v1 = variants[(i * 7) % variants.length];
  const v2 = variants[(i * 11 + 5) % variants.length];
  const q1 = 1 + (i % 2),
    q2 = i % 3 === 0 ? 1 : 0;
  const items = [
    {
      variant_id: v1._id,
      product_id: v1.product_id,
      sku: v1.sku,
      product_name: products.find((p) => p._id.equals(v1.product_id)).name,
      color: v1.color,
      size: v1.size,
      quantity: q1,
      unit_price: v1.selling_price,
      subtotal: q1 * v1.selling_price,
    },
  ];
  if (q2)
    items.push({
      variant_id: v2._id,
      product_id: v2.product_id,
      sku: v2.sku,
      product_name: products.find((p) => p._id.equals(v2.product_id)).name,
      color: v2.color,
      size: v2.size,
      quantity: q2,
      unit_price: v2.selling_price,
      subtotal: q2 * v2.selling_price,
    });
  const subtotal = items.reduce((s, x) => s + x.subtotal, 0);
  const discount = i % 5 === 0 ? 30000 : 0;
  const shipping_fee = i % 4 === 0 ? 0 : 25000;
  const status = orderStatuses[i % orderStatuses.length];
  return {
    _id: id(),
    order_code: `ORD${String(i + 1).padStart(5, "0")}`,
    customer_id: customer._id,
    items,
    subtotal,
    discount_amount: discount,
    shipping_fee,
    total_amount: Math.max(0, subtotal - discount + shipping_fee),
    promotion_code: i % 5 === 0 ? "FREESHIP" : null,
    shipping_address: {
      receiver: customer.full_name,
      phone: customer.phone,
      province: customer.addresses[0].province,
      district: customer.addresses[0].district,
      detail: customer.addresses[0].detail,
    },
    payment_method: i % 3 === 0 ? "bank_transfer" : "cod",
    payment_status: paymentStatuses[i % paymentStatuses.length],
    order_status: status,
    created_by: users[2]._id,
    created_at: daysAgo(1 + i),
    updated_at: daysAgo(i % 5),
    note: i % 8 === 0 ? "Khách cần gọi trước khi giao." : "",
  };
});

const payments = orders.map((o, i) => ({
  _id: id(),
  payment_code: `PAY${String(i + 1).padStart(5, "0")}`,
  order_id: o._id,
  amount: o.total_amount,
  method: o.payment_method,
  status: o.payment_status,
  transaction_reference:
    o.payment_status === "paid"
      ? `DEMO-TXN-${String(i + 1).padStart(5, "0")}`
      : null,
  paid_at: o.payment_status === "paid" ? o.created_at : null,
  created_at: o.created_at,
}));

const auditLogs = Array.from({ length: 50 }, (_, i) => ({
  _id: id(),
  user_id: users[i % users.length]._id,
  action: [
    "LOGIN",
    "CREATE_ORDER",
    "UPDATE_ORDER_STATUS",
    "UPDATE_PRODUCT",
    "STOCK_ADJUSTMENT",
  ][i % 5],
  entity_type: ["user", "order", "order", "product", "inventory"][i % 5],
  entity_id: null,
  description: "Hoạt động demo trong hệ thống quản lý cửa hàng.",
  ip_address: `192.0.2.${10 + (i % 200)}`,
  created_at: daysAgo(i % 30),
}));

const data = {
  roles,
  users,
  customers,
  categories,
  brands,
  products,
  product_variants: variants,
  suppliers,
  purchase_orders: purchaseOrders,
  inventory,
  stock_movements: stockMovements,
  promotions,
  orders,
  payments,
  audit_logs: auditLogs,
};

async function main() {
  const client = new MongoClient(URI);
  try {
    await client.connect();
    const db = client.db(DB_NAME);

    if (await db.collection("users").countDocuments()) return;
    products.forEach((p, i) => {
      p.images = ["grid:" + i];
      p.price = p.price_from;
    });
    for (const x of inventory) {
      x.reserved_quantity = orders
        .filter((o) =>
          ["pending", "confirmed", "processing"].includes(o.order_status),
        )
        .flatMap((o) => o.items)
        .filter((t) => t.variant_id.equals(x.variant_id))
        .reduce((n, t) => n + t.quantity, 0);
      x.available_quantity = x.quantity - x.reserved_quantity;
    }
    for (const o of orders)
      for (const t of o.items)
        t.cost_price = variants.find((v) =>
          v._id.equals(t.variant_id),
        ).cost_price;
    for (const c of customers)
      users.push({
        _id: id(),
        customer_id: c._id,
        email: c.email,
        phone: c.phone,
        full_name: c.full_name,
        role_id: roleByCode.CUSTOMER,
        status: "active",
      });
    for (const u of users) {
      u.role = roles.find((r) => r._id.equals(u.role_id)).code;
      u.password_hash = require("bcryptjs").hashSync("Fashion@123", 10);
    }
    for (const name of COLLECTIONS) {
      if (await db.collection(name).countDocuments()) continue;
      if (data[name]?.length) await db.collection(name).insertMany(data[name]);
    }

    // Indexes: unique business keys and common query paths.
    await Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db
        .collection("customers")
        .createIndex({ customer_code: 1 }, { unique: true }),
      db.collection("categories").createIndex({ code: 1 }, { unique: true }),
      db.collection("brands").createIndex({ code: 1 }, { unique: true }),
      db
        .collection("products")
        .createIndex({ product_code: 1 }, { unique: true }),
      db.collection("products").createIndex({ slug: 1 }, { unique: true }),
      db
        .collection("product_variants")
        .createIndex({ sku: 1 }, { unique: true }),
      db.collection("orders").createIndex({ order_code: 1 }, { unique: true }),
      db.collection("orders").createIndex({ customer_id: 1, created_at: -1 }),
      db
        .collection("inventory")
        .createIndex({ variant_id: 1 }, { unique: true }),
      db.collection("payments").createIndex({ order_id: 1 }),
      db
        .collection("stock_movements")
        .createIndex({ variant_id: 1, created_at: -1 }),
    ]);

    console.log(`Seed completed: database "${DB_NAME}"`);
    for (const name of COLLECTIONS) {
      console.log(
        `${name}: ${await db.collection(name).countDocuments()} documents`,
      );
    }
    console.log("Demo login accounts:");
  } catch (err) {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}
main();
