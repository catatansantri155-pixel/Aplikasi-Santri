const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("src/lib/draf-absensi.ts", "utf8");
const js = ts.transpileModule(source, {compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
}}).outputText;
const db = new Map();
const storage = {getItem: k => db.get(k), setItem: (k,v) => db.set(k,v), removeItem: k => db.delete(k)};
const api = {};
vm.runInNewContext(js, {exports: api, localStorage: storage});
const {tulis, baca, tujuan, hapus, pulihkan, perubahan} = api;
const anggota = new Set(["a","b","c"]);
for (const sesi of ["hifzh","diniyyah","ekstrakurikuler","olahraga"]) {
  const halaman = sesi === "olahraga" ? sesi : "kehadiran";
  const kunci = JSON.stringify(["2026-12-31",sesi,"pagi",2]);
  const d = {halaman,kunci,y:910,waktu:Date.now()-20*60000,kelas:"2",
    pilihan:{a:"hadir",b:"telat",c:"izin",keluar:"sakit"},asal:{c:"hadir"}};
  assert.ok(tulis("guru",d));
  assert.equal(tujuan("lain"),null);
  assert.equal(tujuan("guru"),"/"+halaman);
  assert.equal(baca("guru",halaman,"sore"),null);
  const r = baca("guru",halaman);
  assert.equal(r.y,910);
  const hasil = pulihkan(r,{b:"sakit",c:"hadir"},anggota);
  assert.deepEqual({...hasil},sesi==="olahraga"?{a:"hadir",c:"izin"}:{a:"hadir"});
  assert.deepEqual({...perubahan({a:"hadir",b:"izin"},{a:"hadir"})},{b:"izin"});
  hapus("guru",halaman,kunci);
  assert.equal(tujuan("guru"),null);
  tulis("guru",{...d,waktu:Date.now()-25*3600000});
  assert.equal(baca("guru",halaman),null);
}
storage.setItem = () => { throw Error("QuotaExceeded"); };
assert.equal(tulis("guru",{halaman:"kehadiran"}),false);
console.log("Draf absensi: 4 sesi, isolasi, konflik, kedaluwarsa dan gagal tulis lulus.");
