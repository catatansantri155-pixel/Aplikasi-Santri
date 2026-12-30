// Kontrak regresi kedipan halaman: pemeriksaan sumber dan loader bersama.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const read = (path) => readFileSync(resolve(__dirname, "../src", path), "utf8");
const kerangka = read("components/Kerangka.tsx");
assert.ok(kerangka.includes('process.env.NODE_ENV === "production" && !supabaseTerhubung()'));
assert.ok(kerangka.includes('hasilSesi.pathname === pathname && hasilSesi.status === "siap"'));
assert.ok(kerangka.includes('{kontenSiap ? children : tampak ? <PenandaMuat'));
assert.ok(!kerangka.includes('lama === "siap" ? lama'));
const hifzh = read("app/hifzh/IsiHifzh.tsx");
assert.ok(hifzh.includes('modeContoh ? "contoh" : "supabase"'));
assert.ok(hifzh.includes('if (!modeContoh && !dariSupabase)'));
assert.ok(hifzh.includes('if (!profil) throw new Error'));
assert.ok(hifzh.indexOf('if (memuat) return <PenandaMuat') < hifzh.indexOf('{sumber === "contoh" && ('));
for (const path of ["app/diniyyah/IsiDiniyyah.tsx", "app/ekstrakurikuler/IsiEkstrakurikuler.tsx"]) {
  const modul = read(path);
  assert.ok(modul.includes('if (!muatSelesai) return <PenandaMuat'));
  assert.ok(modul.includes('if (galatMuat) return <KartuGalat'));
  assert.ok(modul.includes('supabaseTerhubung() && (!profilLogin || santriHasil.sumberContoh || semesterHasil.sumberContoh)'));
}
assert.ok(read("app/page.tsx").includes('if (memuatProfil) return <PenandaMuat'));
const muat = read("components/Muat.tsx");
assert.ok(muat.includes('className="layar-muat-indikator"'));
assert.ok(muat.includes('className="rangka-halaman"'));
assert.doesNotMatch(muat, /className="rangka"|className="rangka-baris"|borderRadius:\s*"50%"/);
const css = read("app/liquid-glass.css");
assert.match(css, /body,\s*html\[data-tema="gelap"\] body\s*\{[^}]*background-image:\s*var\(--liquid-canvas\)/);
assert.match(css, /\.penanda-muat\s*\{[^}]*animation:\s*tampil-muat-akses 120ms ease-out 180ms both/);
console.log("Lulus: gerbang produksi dan rute, sumber Hifzh, penantian modul, dan loader tanpa tiruan halaman.");
