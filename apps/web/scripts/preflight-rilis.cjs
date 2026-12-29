// Validasi bentuk konfigurasi build rilis, tanpa koneksi/deploy.
// Proses deploy memanggil skrip ini sebelum build; env harus tersedia di shell.
const assert = require("node:assert/strict");
try {
  assert.ok(!process.env.SANTRI_STAGING_LOCAL, "Mode staging lokal masih aktif");
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  assert.ok(url.protocol === "https:" && /^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname)
    && !url.port && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash,
    "URL project hosted Supabase resmi wajib");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  assert.ok(!Object.entries(process.env).some(([name,value]) =>
    name.startsWith("NEXT_PUBLIC_") && /(?:SERVICE_ROLE|SECRET_KEY|SERVICE_KEY)/i.test(name) && value),
    "Kunci layanan tidak boleh NEXT_PUBLIC");
  assert.ok(!/dummy|fixture|placeholder|your[_-]?key/i.test(key), "Kunci placeholder ditolak");
  if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) {
    const parts = key.split(".");
    assert.ok(parts.length === 3 && parts.every(part => /^[A-Za-z0-9_-]+$/.test(part)));
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    assert.equal(header.alg, "HS256", "Kunci JWT legacy anon harus HS256");
    assert.equal(payload.role, "anon", "Kunci publik bukan role anon");
    assert.equal(payload.ref, url.hostname.split(".")[0], "Project URL dan kunci publik berbeda");
    assert.ok(parts[2].length >= 43, "Bentuk tanda tangan JWT tidak valid");
    assert.ok(Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now(), "Kunci publik kadaluwarsa");
  }
  // Bentuk saja: tidak mengautentikasi, tidak membuktikan koneksi.
  console.log("PASS bentuk konfigurasi build rilis; cek koneksi/secret runtime secara terpisah.");
} catch {
  console.error("GAGAL preflight: project hosted, public anon/publishable key dan mode non-staging wajib valid. Jangan masukkan service key ke NEXT_PUBLIC.");
  process.exitCode = 1;
}
