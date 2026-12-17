// Pemeriksaan regresi lokal tanpa koneksi database produksi.
const { readdirSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawnSync } = require("node:child_process");

const app = resolve(__dirname, "..");
const tests = readdirSync(__dirname)
  .filter((file) => /^verifikasi-.+\.cjs$/.test(file) && file !== "verifikasi-semua.cjs")
  .sort();
let passed = 0;
for (const test of tests) {
  console.log("\n=== " + test + " ===");
  const result = spawnSync(process.execPath, [resolve(__dirname, test)], {
    cwd: app,
    stdio: "inherit",
    timeout: 120000,
  });
  if (result.status === 0) passed++;
  else console.error("GAGAL:", test, result.error ?? result.status);
}
console.log("\nLulus " + passed + "/" + tests.length + " skrip verifikasi lokal.");
process.exitCode = passed === tests.length && tests.length > 0 ? 0 : 1;
