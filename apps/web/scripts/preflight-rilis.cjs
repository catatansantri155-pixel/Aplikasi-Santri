// Pemeriksaan konfigurasi build rilis, tidak menghubungi layanan atau deploy.
const assert = require("node:assert/strict");
try {
  assert.notEqual(process.env.SANTRI_STAGING_LOCAL, "1", "Mode staging lokal masih aktif");
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  assert.ok(url.protocol === "https:" && /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
    && !url.port && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash,
    "URL hosted Supabase resmi wajib (bukan loopback, dummy, atau URL bertanda query)");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  assert.ok(key, "Kunci publik belum diisi");
  assert.ok(!process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY, "Kunci layanan tidak boleh NEXT_PUBLIC");
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    const payload = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8"));
    assert.equal(payload.role, "anon", "Kunci publik bukan role anon");
    if (payload.ref) assert.equal(payload.ref, url.hostname.split(".")[0], "Project URL dan kunci publik berbeda");
  }
  // Ini validasi bentuk, bukan autentikasi atau verifikasi tanda tangan.
  console.log("PASS bentuk konfigurasi build rilis; cek koneksi/secret runtime secara terpisah.");
} catch {
  console.error("GAGAL preflight: URL hosted, public anon/publishable key, dan mode non-staging wajib valid. Jangan masukkan service key ke NEXT_PUBLIC.");
  process.exitCode = 1;
}
