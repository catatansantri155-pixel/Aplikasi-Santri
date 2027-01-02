import assert from "node:assert/strict";
import { buatPenjagaPermintaan, tanggalKehadiranValid, slotUntukKelas, pilihSlotKelas, barisKonteksKehadiran } from "../src/lib/kehadiran-konteks";
import { ambilKehadiran, simpanKehadiranMassal, type JadwalSesi, type BarisKehadiran } from "../src/lib/data/kehadiran";
import { ambilDaftarSantri } from "../src/lib/data/santri";

async function main() {
  const penjaga = buatPenjagaPermintaan();
  const lama = penjaga.mulai();
  const baru = penjaga.mulai();
  assert.equal(lama(), false);
  assert.equal(baru(), true);
  penjaga.batalkan();
  assert.equal(baru(), false);
  for (const t of ["", "2026-02-29", "2026-02-30", "2026-13-01", "2026-1-1"])
    assert.equal(tanggalKehadiranValid(t), false);
  assert.equal(tanggalKehadiranValid("2028-02-29"), true);

  const slot = (id: string, kelasTingkat: number | null, kelasId: string | null, aktif = true): JadwalSesi =>
    ({ id, kelasTingkat, kelasId, aktif, jenis: "diniyyah", jamLabel: "08.00", mapel: id, kelasNama: null });
  const jadwal = [slot("k1", 1, "kelas1"), slot("k2", 2, "kelas2"), slot("lama", 1, "kelas1", false), slot("relasi-hilang", null, "kelas3")];
  assert.equal(pilihSlotKelas(slotUntukKelas(jadwal, 1, "diniyyah"), "k2")?.id, "k1");
  assert.equal(pilihSlotKelas(slotUntukKelas(jadwal, 2, "diniyyah"), null)?.id, "k2");
  assert.equal(pilihSlotKelas(slotUntukKelas(jadwal, 3, "diniyyah"), null), null);
  assert.deepEqual(slotUntukKelas([...jadwal, slot("umum", null, null)], 3, "diniyyah").map(j => j.id), ["umum"]);

  const row: BarisKehadiran = { id: "row", santriId: "a", tanggal: "2030-01-01", sesiJenis: "diniyyah", jadwalId: null, jamLabel: "-", status: "telat", mapel: null, topik: null, ringkasanMateri: null, pengisiNama: null };
  const rows: BarisKehadiran[] = [row, { ...row, tanggal: "2030-01-02" }, { ...row, jadwalId: "slot" }, { ...row, santriId: "b" }, { ...row, sesiJenis: "hifzh" }];
  assert.deepEqual(barisKonteksKehadiran(rows, row.tanggal, "diniyyah", null, new Set(["a"])), [row]);

  // Data contoh: tidak boleh mengganti status tersimpan dengan simpan ulang.
  const a = (await ambilDaftarSantri()).data[0];
  const entri = [{ santriId: a.id, status: "telat" as const }];
  const simpan = { tanggal: row.tanggal, sesiJenis: "diniyyah" as const, jadwalId: null, topik: "Bab fa'il", ringkasanMateri: "Fa'il adalah isim yang dirafakkan.", entri };
  assert.equal((await simpanKehadiranMassal(simpan)).data.tersimpan, 1);
  const ulang = await simpanKehadiranMassal({ ...simpan, entri: [{ santriId: a.id, status: "alpa" }] });
  assert.equal(ulang.data.tersimpan, 0);
  assert.equal(ulang.data.sudahTersimpan, 1);
  await simpanKehadiranMassal({ ...simpan, jadwalId: "slot-fiksi" });
  assert.equal((await ambilKehadiran(row.tanggal, "diniyyah", null)).data.length, 1);
  assert.equal((await ambilKehadiran(row.tanggal, "diniyyah", null)).data[0].status, "telat");
  assert.equal((await ambilKehadiran(row.tanggal, "diniyyah", null)).data[0].topik, "Bab fa'il");
  assert.equal((await ambilKehadiran(row.tanggal, "diniyyah", null)).data[0].ringkasanMateri, "Fa'il adalah isim yang dirafakkan.");
  assert.equal((await ambilKehadiran(row.tanggal, "diniyyah")).data.length, 2);
  await assert.rejects(simpanKehadiranMassal({ ...simpan, tanggal: "" }), /Tanggal/);
  await assert.rejects(simpanKehadiranMassal({ ...simpan, entri: [...entri, ...entri] }), /dua kali/);
  console.log("Lulus: permintaan basi, tanggal valid, slot kelas, konteks data, null vs semua slot, simpan idempoten, entri ganda.");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
