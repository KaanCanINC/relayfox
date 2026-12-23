const esbuild = require("esbuild");
const fs = require("node:fs");
const base = "plugins/relayfox/";
const libraries = new Set();
for (const [entry, out, external] of [
  ["server.js", "server.cjs", ["./bridge.js"]],
  ["bridge-source.cjs", "bridge.js", ["bufferutil", "utf-8-validate"]],
]) {
  const result = esbuild.buildSync({
    entryPoints: [base + entry],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    external,
    outfile: base + out,
    legalComments: "eof",
    metafile: true,
  });
  for (const input of Object.keys(result.metafile.inputs)) {
    if (!input.startsWith("node_modules/")) continue;
    let dir = require("node:path").dirname(input);
    while (
      dir.startsWith("node_modules/") &&
      !fs.existsSync(dir + "/package.json")
    )
      dir = require("node:path").dirname(dir);
    while (
      dir.startsWith("node_modules/") &&
      !JSON.parse(fs.readFileSync(dir + "/package.json")).name
    ) {
      dir = require("node:path").dirname(dir);
      while (
        dir.startsWith("node_modules/") &&
        !fs.existsSync(dir + "/package.json")
      )
        dir = require("node:path").dirname(dir);
    }
    if (dir.startsWith("node_modules/")) libraries.add(dir);
  }
}
const notices = [...libraries].sort().map((dir) => {
  const mod = JSON.parse(fs.readFileSync(dir + "/package.json"));
  const file = fs
    .readdirSync(dir)
    .find((f) => /^licen[cs]e(\.(md|txt))?$/i.test(f));
  if (!file) throw Error("Missing notice for " + dir);
  return (
    mod.name +
    " " +
    mod.version +
    " — " +
    mod.license +
    "\n" +
    fs.readFileSync(dir + "/" + file, "utf8").trim()
  );
});
fs.writeFileSync(base + "THIRD_PARTY_NOTICES.txt", notices.join("\n\n") + "\n");
