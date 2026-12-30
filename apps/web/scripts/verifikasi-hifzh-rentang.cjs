// Regresi data rentang surat, tanpa akses produksi.
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const { mkdirSync, unlinkSync } = require("node:fs");
const app = resolve(__dirname, "..");
const out = resolve(app, "node_modules/.cache/santri-verifikasi-hifzh-rentang.cjs");
mkdirSync(resolve(app, "node_modules/.cache"), { recursive: true });
try {
  buildSync({ entryPoints: [resolve(__dirname, "verifikasi-hifzh-rentang.ts")], outfile: out, bundle: true, platform: "node", packages: "external", tsconfig: resolve(app, "tsconfig.json") });
  const r = spawnSync(process.execPath, [out], { cwd: app, env: {...process.env, NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: ""}, stdio: "inherit", timeout: 30000 });
  if (r.error) throw r.error;
  assert.equal(r.status, 0);
} finally { try { unlinkSync(out); } catch {} }
