import assert from "node:assert/strict";
import { DAFTAR_SURAT, JUMLAH_AYAT_SURAT, formatRentangSurat, normalisasiSuratSampai, validasiRentangSurat } from "@/lib/surat";
import { setoranLaporan } from "@/lib/laporan-bagian";
import { SEMUA_JENIS_SETORAN, nilaiSetoran } from "@/lib/hifzh";
import type { SetoranHifzh } from "@/lib/data/hifzh";
assert.equal(DAFTAR_SURAT.length, 114);
assert.equal(JUMLAH_AYAT_SURAT.length, 114);
assert.equal(new Set(DAFTAR_SURAT).size, 114);
const lintas = { surat: "Al-Baqarah", suratSampai: "Ali Imran", ayatDari: 210, ayatSampai: 13 };
assert.equal(validasiRentangSurat(lintas), null);
assert.equal(formatRentangSurat(lintas), "Al-Baqarah ayat 210 – Ali Imran ayat 13");
assert.equal(normalisasiSuratSampai("Al-Baqarah", "Al-Baqarah"), null);
assert.equal(normalisasiSuratSampai("Al-Baqarah", ""), null);
assert.ok(validasiRentangSurat({...lintas, suratSampai: null}));
assert.ok(validasiRentangSurat({...lintas, suratSampai: "Al-Fatihah"}));
assert.ok(validasiRentangSurat({...lintas, suratSampai: "Tidak dikenal"}));
assert.ok(validasiRentangSurat({...lintas, ayatDari: 287}));
assert.ok(validasiRentangSurat({...lintas, ayatSampai: 201}));
assert.ok(validasiRentangSurat({...lintas, ayatSampai: 0}));
assert.ok(validasiRentangSurat({...lintas, ayatSampai: 1.5}));
assert.equal(validasiRentangSurat({surat: "Surat ejaan lama", ayatDari: 5, ayatSampai: 9}), null);
assert.equal(formatRentangSurat({surat: "Al-Baqarah", ayatDari: 1, ayatSampai: 10}), "Al-Baqarah ayat 1–10");
for (let i=0; i<113; i++) {
  const r = {surat: DAFTAR_SURAT[i], suratSampai: DAFTAR_SURAT[i+1], ayatDari: JUMLAH_AYAT_SURAT[i], ayatSampai: 1};
  assert.equal(validasiRentangSurat(r), null);
  assert.ok(validasiRentangSurat({...r, ayatDari: r.ayatDari+1}));
}
for (const jenis of SEMUA_JENIS_SETORAN) {
  const s: SetoranHifzh = {id:"dummy",santriId:"dummy",santriNama:"Santri Fiksi",tanggalMasehi:"2026-12-30",tanggalHijriah:"Fiksi",jenis,halaman:1,...lintas,rg:0,kk:0,kb:0,catatanRincian:null,nilaiHuruf:nilaiSetoran(jenis,0,0,0),penyimakId:null,penyimakNama:"Fiksi",tugasBerikutnya:null};
  const r = setoranLaporan([s], []);
  assert.equal(r.baris[0][r.kolom.indexOf("Surat awal")], "Al-Baqarah");
  assert.equal(r.baris[0][r.kolom.indexOf("Ayat awal")], 210);
  assert.equal(r.baris[0][r.kolom.indexOf("Surat akhir")], "Ali Imran");
  assert.equal(r.baris[0][r.kolom.indexOf("Ayat akhir")], 13);
  assert.equal(r.baris[0].length, r.kolom.length);
}
console.log("PASS: 114 surat, 113 batas lintas surat, validasi lama/baru dan laporan semua jenis setoran.");
