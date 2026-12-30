// Probe and decode before publishing the original file.
const sharp = require("sharp");
async function verify() {
  const image = sharp(process.argv[2], {
    failOn: "warning",
    limitInputPixels: 4096 * 8192,
  });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) throw Error("format");
  await image.stats();
  process.stdout.write(format === "jpeg" ? "jpg" : format);
}
verify().catch(() => {
  process.exitCode = 1;
});
