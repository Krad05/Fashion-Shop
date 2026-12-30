// Local snapshots, including ObjectIds, timestamps, indexes and uploaded files.
const { MongoClient, BSON } = require("mongodb");
const fs = require("node:fs");
const path = require("node:path");
const z = require("node:zlib");
const client = new MongoClient("mongodb://127.0.0.1:27028/?replicaSet=fashion");
async function main() {
  const [mode, source] = process.argv.slice(2);
  const test = process.env.FASHION_TEST === "1";
  const root = test ? "test-backups" : "backups";
  const pointer = test ? "data/test-db.txt" : "data/active-db.txt";
  const db = client.db(
    fs.existsSync(pointer)
      ? fs.readFileSync(pointer, "utf8").trim()
      : test
        ? "fashion_test"
        : "fashion_shop",
  );
  const uploads = test ? "data/test-uploads" : "Api/wwwroot/uploads";
  const day = new Date(Date.now() + 25200000).toISOString().slice(0, 10);
  const folder = path.resolve(
    root,
    mode === "daily" ? day : day + "-" + Date.now(),
  );
  if (mode === "restore" || mode === "activate") {
    if (
      !/^\d{4}-\d\d-\d\d(-\d+)?$/.test(path.basename(source)) ||
      path.dirname(path.resolve(source)) !== path.resolve(root)
    )
      throw Error("Invalid backup");
    const dump = BSON.EJSON.parse(
      z.gunzipSync(fs.readFileSync(path.join(source, "shop.gz"))).toString(),
      { relaxed: false },
    );
    const dest = client.db(
      (test ? "fashion_check_" : "fashion_restore_") + Date.now(),
    );
    for (const [name, { rows, indexes }] of Object.entries(dump)) {
      await dest.createCollection(name);
      if (rows.length) await dest.collection(name).insertMany(rows);
      for (const { name: index, key, unique } of indexes)
        if (index !== "_id_")
          await dest
            .collection(name)
            .createIndex(
              Object.fromEntries(
                Object.entries(key).map(([k, v]) => [k, Number(v)]),
              ),
              { unique: !!unique, name: index },
            );
    }
    if (mode === "activate") {
      if (
        !dump.users?.rows?.some(
          (u) => u.role === "ADMIN" && u.status === "active",
        )
      )
        throw Error("Missing admin");
      if (fs.existsSync(path.join(source, "uploads")))
        fs.cpSync(path.join(source, "uploads"), uploads, {
          recursive: true,
          force: true,
        });
      fs.writeFileSync(pointer + ".new", dest.databaseName);
      fs.renameSync(pointer + ".new", pointer);
    }
    console.log(dest.databaseName);
    return;
  }
  if (fs.existsSync(path.join(folder, "shop.gz"))) return;
  const names = await db.listCollections().toArray();
  if (!names.length) throw Error("Missing database");
  const snapshot = {};
  const session = client.startSession();
  try {
    for (const { name } of names)
      snapshot[name] = { indexes: await db.collection(name).indexes() };
    await session.withTransaction(
      async () => {
        for (const { name } of names)
          snapshot[name].rows = await db
            .collection(name)
            .find({}, { session })
            .toArray();
      },
      { readConcern: { level: "snapshot" } },
    );
  } finally {
    await session.endSession();
  }
  fs.mkdirSync(folder, { recursive: true });
  if (fs.existsSync(uploads))
    fs.cpSync(uploads, path.join(folder, "uploads"), {
      recursive: true,
    });
  fs.writeFileSync(
    path.join(folder, "shop.tmp"),
    z.gzipSync(BSON.EJSON.stringify(snapshot, { relaxed: false })),
  );
  fs.renameSync(path.join(folder, "shop.tmp"), path.join(folder, "shop.gz"));
  const entries = fs
    .readdirSync(root, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() &&
        /^\d{4}-\d\d-\d\d(-\d+)?$/.test(e.name) &&
        fs.existsSync(path.join(root, e.name, "shop.gz")),
    )
    .map((e) => e.name)
    .sort(
      (a, b) =>
        fs.statSync(path.join(root, b, "shop.gz")).mtimeMs -
        fs.statSync(path.join(root, a, "shop.gz")).mtimeMs,
    );
  for (const entry of entries
    .filter((x) => !source || x !== path.basename(source))
    .slice(source ? 29 : 30)) {
    const target = path.resolve(root, entry);
    if (
      path.dirname(target) !== path.resolve(root) ||
      fs.lstatSync(target).isSymbolicLink()
    )
      throw Error("Unsafe path");
    fs.rmSync(target, { recursive: true });
  }
  console.log("Backup:", folder);
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.close());

