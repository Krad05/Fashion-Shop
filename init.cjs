const { MongoClient } = require("mongodb");
async function init() {
  const c = await MongoClient.connect(
    "mongodb://127.0.0.1:27028/?directConnection=true",
    { serverSelectionTimeoutMS: 15000 },
  );
  const a = c.db("admin");
  if (!(await a.command({ hello: 1 })).setName)
    await a.command({
      replSetInitiate: {
        _id: "fashion",
        members: [{ _id: 0, host: "127.0.0.1:27028" }],
      },
    });
  while (!(await a.command({ hello: 1 })).isWritablePrimary)
    await new Promise((r) => setTimeout(r, 500));
  await c.close();
  require("./seed.cjs");
}
init().catch((e) => {
  console.error(e);
  process.exit(1);
});
