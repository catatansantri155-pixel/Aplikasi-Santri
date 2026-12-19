import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STATUS_KEHADIRAN, LABEL_STATUS, SINGKATAN_STATUS, ambilRiwayatKehadiranSantri, simpanKehadiranMassal, ajukanRevisiKehadiran, ambilLogRevisiSantri } from "../src/lib/data/kehadiran";
import { ambilRekapPekanan, ambilRekapSemester, ringkasPerKelas } from "../src/lib/data/rekap";
import { ambilDaftarSantri } from "../src/lib/data/santri";
import { ambilDaftarSesi, ambilKehadiranSesi, simpanKehadiranSesi } from "../src/lib/data/olahraga";
import { isiKosongSebagaiHadir, hitungTertimpa } from "../src/lib/kehadiran-isi";
import { kehadiranLaporan, rekapSantriLaporan, rekapKelasLaporan, sesiOlahragaLaporan } from "../src/lib/laporan-bagian";
import { csvLaporan } from "../src/lib/laporan-unduh";

async function main() {
  assert.deepEqual(STATUS_KEHADIRAN, ["hadir", "sakit", "izin", "alpa", "telat"]);
  assert.equal(LABEL_STATUS.telat, "Telat");
  assert.equal(SINGKATAN_STATUS.telat, "T");
  assert.deepEqual(isiKosongSebagaiHadir({ a: "telat" }, ["a", "b"]), { a: "telat", b: "hadir" });
  assert.equal(hitungTertimpa({ a: "telat" }, ["a"]), 1);

  const { data: santri } = await ambilDaftarSantri();
  const a = santri[0];
  const tanggal = "2026-12-19";
  // One late, one absent, one on time; Diniyyah should not be included in Hifzh.
  for (const [i, status] of (["telat", "alpa", "hadir"] as const).entries()) {
    await simpanKehadiranMassal({ tanggal, sesiJenis: "hifzh", jadwalId: "contoh-" + i, entri: [{ santriId: a.id, status }] });
  }
  await simpanKehadiranMassal({ tanggal, sesiJenis: "diniyyah", jadwalId: null, entri: [{ santriId: a.id, status: "telat" }] });
  const history = (await ambilRiwayatKehadiranSantri(a.id, true)).data.filter(r => r.tanggal === tanggal);
  assert.equal(history.filter(r => r.status === "telat").length, 2);
  const pekan = (await ambilRekapPekanan("hifzh")).data.find(r => r.santriId === a.id && r.pekanMulai === "2026-12-14");
  assert.ok(pekan);
  assert.deepEqual([pekan.jumlahHadir, pekan.jumlahTelat, pekan.jumlahAlpa, pekan.totalSesi, pekan.persenHadir], [1, 1, 1, 3, 66.7]);
  const kelas = ringkasPerKelas([pekan])[0];
  assert.deepEqual([kelas.jumlahTelat, kelas.jumlahAlpa, kelas.totalSesi, kelas.persenHadir], [1, 1, 3, 66.7]);
  const semester = (await ambilRekapSemester("hifzh")).data.find(r => r.santriId === a.id);
  assert.ok(semester && semester.jumlahTelat >= 1);
  assert.equal(semester.jumlahHadir + semester.jumlahTelat + semester.jumlahAlpa + semester.jumlahIzin + semester.jumlahSakit, semester.totalSesi);
  for (const b of [kehadiranLaporan(history, santri), rekapSantriLaporan([pekan]), rekapKelasLaporan([kelas])]) {
    const csv = csvLaporan({ judul: "Uji", cakupan: "Fiksi", contoh: true, bagian: [b] });
    assert.match(csv, /"Telat"/);
  }
  const lama = history.find(r => r.sesiJenis === "hifzh" && r.status === "alpa")!;
  const log = (await ajukanRevisiKehadiran({ kehadiranId: lama.id, statusBaru: "telat", alasan: "Data fiksi" })).data;
  assert.equal(log.statusLama, "alpa");
  assert.equal(log.statusBaru, "telat");
  assert.ok((await ambilLogRevisiSantri(a.id)).data.some(r => r.id === log.id && r.statusBaru === "telat"));
  const revisi = (await ambilRekapPekanan("hifzh")).data.find(r => r.santriId === a.id && r.pekanMulai === "2026-12-14")!;
  assert.deepEqual([revisi.jumlahTelat, revisi.jumlahAlpa, revisi.persenHadir], [2, 0, 100]);
  const sesi = (await ambilDaftarSesi()).data[0];
  await simpanKehadiranSesi(sesi.id, [{ santriId: a.id, status: "telat" }]);
  assert.ok((await ambilKehadiranSesi(sesi.id)).data.some(r => r.santriId === a.id && r.status === "telat"));
  const olahraga = (await ambilDaftarSesi()).data.find(r => r.id === sesi.id)!;
  assert.ok(olahraga.jumlahTelat > 0);
  assert.ok(sesiOlahragaLaporan([olahraga]).kolom.includes("Jumlah telat"));
  const sql = readFileSync("../../supabase/migrations/20261219080000_status_kehadiran_telat.sql", "utf8");
  assert.match(sql, /alter type public\.status_kehadiran add value if not exists 'telat'/);
  assert.equal((sql.match(/security_invoker = true/g) ?? []).length, 2);
  assert.equal((sql.match(/k\.status::text = 'telat'\) as jumlah_telat/g) ?? []).length, 2);
  console.log("Lulus: 5 status, simpan dan revisi Telat (log), rekap pekanan/semester/kelas, filter sesi, persentase, CSV, olahraga, kontrak migrasi tanpa RLS berubah.");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
