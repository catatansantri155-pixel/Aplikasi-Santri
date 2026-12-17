// Configuration-only checks: no network, no real keys, no deploy.
const { build } = require("esbuild");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const out = "node_modules/.cache/verifikasi-konfigurasi.cjs";
(async () => {
  try {
    await build({
      entryPoints: ["next.config.ts"], outfile: out, bundle: true, platform: "node",
      plugins: [{ name: "no-runtime", setup(b) {
        b.onResolve({ filter: /^@opennextjs\/cloudflare$/ }, () => ({ path: "stub", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export function initOpenNextCloudflareForDev(){}" }));
      }}],
    });
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (/^(NEXT_PUBLIC_SUPABASE|SUPABASE|SANTRI_STAGING)/.test(key)) delete env[key];
    const csp = "require('./" + out + "').default.headers().then(h=>console.log(h[0].headers.find(x=>x.key==='Content-Security-Policy').value))";
    const run = (code, extra = {}) => spawnSync(process.execPath, ["-e", code], { encoding: "utf8", env: { ...env, ...extra } });
    const normal = run(csp);
    assert.equal(normal.status, 0);
    assert.ok(!normal.stdout.includes("127.0.0.1"));
    const local = run(csp, { SANTRI_STAGING_LOCAL: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
    assert.equal(local.status, 0);
    assert.ok(local.stdout.includes("http://127.0.0.1:54321") && local.stdout.includes("ws://127.0.0.1:54321"));
    assert.ok(local.stdout.includes("frame-ancestors 'none'"));
    for (const url of ["https://dummy.invalid", "http://localhost:54321/private", "http://localhost.evil.test:54321", "http://localhost", "http://user:pass@localhost:54321"]) {
      assert.notEqual(run(csp, { SANTRI_STAGING_LOCAL: "1", NEXT_PUBLIC_SUPABASE_URL: url }).status, 0);
    }
    const preflight = extra => spawnSync(process.execPath, ["scripts/preflight-rilis.cjs"], { env: { ...env, ...extra }, encoding: "utf8" }).status;
    const dummy = { NEXT_PUBLIC_SUPABASE_URL: "https://qa-dummy.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_dummy" };
    assert.equal(preflight(dummy), 0);
    assert.notEqual(preflight({}), 0);
    assert.notEqual(preflight({ ...dummy, SANTRI_STAGING_LOCAL: "1" }), 0);
    assert.notEqual(preflight({ ...dummy, NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "dummy-do-not-expose" }), 0);
    assert.notEqual(preflight({ ...dummy, NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_dummy" }), 0);
    console.log("PASS: CSP produksi tetap, loopback opt-in, hosted/path/credential invalid ditolak; gate bentuk konfigurasi rilis.");
  } finally { if (fs.existsSync(out)) fs.unlinkSync(out); }
})().catch(e => { console.error(e); process.exitCode = 1; });
