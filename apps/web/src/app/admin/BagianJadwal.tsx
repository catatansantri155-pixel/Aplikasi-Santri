"use client";
import ui from "../akun-admin-ui.module.css";
import Link from "next/link";
import { Putaran, RangkaKartu } from "@/components/Muat";

/**
 * Kelola slot jadwal (rapat 22 Des 2026) — tab "Jadwal" Panel Admin,
 * khusus admin. Admin menambah/mengubah/menonaktifkan/menghapus slot
 * jadwal_sesi (jenis sesi hifzh/diniyyah/ekstrakurikuler, jamLabel,
 * mapel/pelajaran) agar jam pelajaran bisa custom per pelajaran:
 * kehadiran dicatat per slot, jadi guru berbeda per pelajaran
 * mengisi slotnya masing-masing (penautan pengajar-kelas tetap
 * menyaring santri yang tampil, tidak dilonggarkan di sini).
 * Slot nonaktif hilang dari pilihan kehadiran; kehadiran lama tetap
 * utuh. Pola tampilan meniru persis Kelola semester (admin-panel-v2,
 * editor terlipat, kartu daftar, tombol semester) dan aksi
 * Ubah/Nonaktifkan/Hapus pada Kelola mata pelajaran diniyyah.
 * Tulis di database khusus admin (policy jadwal_tulis_admin).
 */
import { useCallback, useEffect, useState } from "react";
import { Ikon, LingkaranIkon } from "@/components/Ikon";
import KartuGalat from "@/components/KartuGalat";
import {
  LABEL_SESI,
  ambilSemuaJadwalSesi,
  aturAktifJadwalSesi,
  hapusJadwalSesi,
  tambahJadwalSesi,
  ubahJadwalSesi,
  type JadwalSesi,
  type SesiKehadiran,
} from "@/lib/data/kehadiran";
import { ambilKelasAdmin, type KelasRingkasan } from "@/lib/data/admin";

const JENIS_SLOT: SesiKehadiran[] = ["hifzh", "diniyyah", "ekstrakurikuler"];

export default function BagianJadwal() {
  const [daftarSlot, setDaftarSlot] = useState<JadwalSesi[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [pesanGalat, setPesanGalat] = useState(false);
  const [pesanSlotId, setPesanSlotId] = useState<string | null>(null);

  // Formulir slot baru
  const [jenisBaru, setJenisBaru] = useState<SesiKehadiran>("diniyyah");
  const [jamBaru, setJamBaru] = useState("");
  const [mapelBaru, setMapelBaru] = useState("");
  const [kelasBaru, setKelasBaru] = useState("");
  const [daftarKelas, setDaftarKelas] = useState<KelasRingkasan[]>([]);

  // Formulir ubah slot (satu baris pada satu waktu)
  const [editId, setEditId] = useState<string | null>(null);
  const [jenisEdit, setJenisEdit] = useState<SesiKehadiran>("diniyyah");
  const [jamEdit, setJamEdit] = useState("");
  const [mapelEdit, setMapelEdit] = useState("");
  const [kelasEdit, setKelasEdit] = useState("");

  const muat = useCallback(async () => {
    setGalatMuat(null);
    try {
      const [hasil, kelasHasil] = await Promise.all([
        ambilSemuaJadwalSesi(),
        ambilKelasAdmin().catch(() => null),
      ]);
      setDaftarSlot(hasil.data);
      if (kelasHasil) setDaftarKelas(kelasHasil.data);
    } catch (e: unknown) {
      setGalatMuat(
        e instanceof Error ? e.message : "Gagal memuat slot jadwal.",
      );
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  async function tanganiTambah() {
    setPesanSlotId(null);
    setPesanGalat(false);
    setPesan(null);
    setSibuk(true);
    try {
      const hasil = await tambahJadwalSesi({
        jenis: jenisBaru,
        jamLabel: jamBaru,
        mapel: mapelBaru.trim() || null,
        kelasId: kelasBaru || null,
      });
      setPesan(
        `Slot tersimpan: ${LABEL_SESI[hasil.data.jenis]} · ${hasil.data.jamLabel}` +
          (hasil.data.mapel ? ` · ${hasil.data.mapel}` : "") +
          ` · ${hasil.data.kelasNama ?? "Semua kelas"}` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      setJamBaru("");
      setMapelBaru("");
      setKelasBaru("");
      await muat();
    } catch (e: unknown) {
      setPesanGalat(true);
      setPesan(e instanceof Error ? e.message : "Gagal menambah slot.");
    } finally {
      setSibuk(false);
    }
  }

  function mulaiUbah(slot: JadwalSesi) {
    setPesanSlotId(slot.id);
    setPesanGalat(false);
    setEditId(slot.id);
    setJenisEdit(slot.jenis);
    setJamEdit(slot.jamLabel);
    setMapelEdit(slot.mapel ?? "");
    setKelasEdit(slot.kelasId ?? "");
    setPesan(null);
  }

  async function tanganiSimpanUbah() {
    if (!editId) return;
    setPesanSlotId(editId);
    setPesanGalat(false);
    setPesan(null);
    setSibuk(true);
    try {
      const hasil = await ubahJadwalSesi(editId, {
        jenis: jenisEdit,
        jamLabel: jamEdit,
        mapel: mapelEdit.trim() || null,
        kelasId: kelasEdit || null,
      });
      setPesan(
        `Perubahan slot tersimpan: ${LABEL_SESI[hasil.data.jenis]} · ${hasil.data.jamLabel}` +
          (hasil.data.mapel ? ` · ${hasil.data.mapel}` : "") +
          ` · ${hasil.data.kelasNama ?? "Semua kelas"}.`,
      );
      setEditId(null);
      await muat();
    } catch (e: unknown) {
      setPesanGalat(true);
      setPesan(e instanceof Error ? e.message : "Gagal mengubah slot.");
    } finally {
      setSibuk(false);
    }
  }

  async function tanganiAktif(slot: JadwalSesi) {
    setPesanSlotId(slot.id);
    setPesanGalat(false);
    setPesan(null);
    setSibuk(true);
    try {
      await aturAktifJadwalSesi(slot.id, !slot.aktif);
      setPesan(
        slot.aktif
          ? `Slot ${slot.jamLabel} dinonaktifkan — hilang dari pilihan kehadiran, kehadiran lamanya tetap tersimpan.`
          : `Slot ${slot.jamLabel} diaktifkan kembali.`,
      );
      await muat();
    } catch (e: unknown) {
      setPesanGalat(true);
      setPesan(
        e instanceof Error ? e.message : "Gagal mengubah status slot.",
      );
    } finally {
      setSibuk(false);
    }
  }

  async function tanganiHapus(slot: JadwalSesi) {
    if (
      !window.confirm(
        `Hapus slot ${LABEL_SESI[slot.jenis]} · ${slot.jamLabel}${slot.mapel ? ` · ${slot.mapel}` : ""}? Slot yang sudah memiliki riwayat kehadiran tidak bisa dihapus. Nonaktifkan slot tersebut agar riwayat tetap terjaga.`,
      )
    ) {
      return;
    }
    setPesanSlotId(slot.id);
    setPesanGalat(false);
    setPesan(null);
    setSibuk(true);
    try {
      await hapusJadwalSesi(slot.id);
      if (editId === slot.id) setEditId(null);
      setPesanSlotId(null);
      setPesan(`Slot ${slot.jamLabel} dihapus.`);
      await muat();
    } catch (e: unknown) {
      setPesanGalat(true);
      setPesan(e instanceof Error ? e.message : "Gagal menghapus slot.");
    } finally {
      setSibuk(false);
    }
  }

  const kolomSlot = (
    jenis: SesiKehadiran,
    setJenis: (j: SesiKehadiran) => void,
    jam: string,
    setJam: (s: string) => void,
    mapel: string,
    setMapel: (s: string) => void,
    kelas: string,
    setKelas: (s: string) => void,
  ) => (
    <>
      <label>
        Jenis sesi
        <select
          className="masukan"
          value={jenis}
          disabled={sibuk}
          onChange={(e) => setJenis(e.target.value as SesiKehadiran)}
        >
          {JENIS_SLOT.map((j) => (
            <option key={j} value={j}>
              {LABEL_SESI[j]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Kelas
        <select
          className="masukan"
          value={kelas}
          disabled={sibuk}
          onChange={(e) => setKelas(e.target.value)}
        >
          <option value="">Semua kelas</option>
          {daftarKelas.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
            </option>
          ))}
        </select>
        <small className={ui.caption}>Jam sama bisa beda pelajaran tiap kelas.</small>
      </label>
      <label>
        Jam
        <input
          type="text"
          className="masukan"
          value={jam}
          disabled={sibuk}
          onChange={(e) => setJam(e.target.value)}
          placeholder="Mis. 07.00–08.00"
        />
        <small className={ui.caption}>Bisa juga berupa waktu seperti Ba’da Subuh.</small>
      </label>
      <label className={ui.scheduleSubject}>
        Mapel / pelajaran <small className={ui.caption}>(opsional)</small>
        <input
          type="text"
          className="masukan"
          value={mapel}
          disabled={sibuk}
          onChange={(e) => setMapel(e.target.value)}
          placeholder="Mis. Nahwu"
        />
      </label>
    </>
  );

  const aktif = daftarSlot.filter((slot) => slot.aktif).length;
  const pesanTampil = (id: string | null) => pesan && pesanSlotId === id ? (
    <p className={`${ui.feedback} ${pesanGalat ? ui.feedbackError : ""}`} role={pesanGalat ? "alert" : "status"}>{pesan}</p>
  ) : null;

  return (
    <section className="admin-bagian admin-panel-v2">
      <h2>Kelola slot jadwal</h2>
      <p>Atur jam dan pelajaran per sesi dan per kelas untuk pencatatan kehadiran. Slot Semua kelas tampil untuk setiap kelas. Slot nonaktif tidak muncul dalam pilihan kehadiran; riwayat tetap tersimpan.</p>
      {!memuat && !galatMuat && (
        <div className={`${ui.stats} ${ui.scheduleStats}`} aria-label="Ringkasan slot jadwal">
          <div><small>Total slot</small><strong>{daftarSlot.length}</strong></div>
          <div><small>Aktif</small><strong>{aktif}</strong></div>
          <div><small>Nonaktif</small><strong>{daftarSlot.length - aktif}</strong></div>
        </div>
      )}
      {galatMuat && <KartuGalat pesan={galatMuat} onCobaLagi={() => void muat()} />}
      <details className={ui.editor} id="tambah-slot">
        <summary>
          <span><Ikon nama="jam" ukuran={18} /> Tambah slot baru</span>
          <Ikon nama="chevron-kanan" ukuran={17} />
        </summary>
        <div className={`formulir ${ui.scheduleForm}`}>
          {kolomSlot(jenisBaru, setJenisBaru, jamBaru, setJamBaru, mapelBaru, setMapelBaru, kelasBaru, setKelasBaru)}
          <button type="button" className="tombol" onClick={() => void tanganiTambah()} disabled={sibuk || !jamBaru.trim()}>
            {sibuk && <Putaran />} {sibuk ? "Menyimpan…" : "Tambah slot"}
          </button>
        </div>
      </details>
      {pesanTampil(null)}

      <div className={ui.listHeading}>
        <h3>Daftar slot</h3>
        {!memuat && !galatMuat && <span>{daftarSlot.length} slot</span>}
      </div>
      {memuat ? <RangkaKartu /> : galatMuat ? null : daftarSlot.length === 0 ? (
        <div className={ui.empty}>Belum ada slot jadwal. Tambahkan slot pertama melalui formulir di atas. Kehadiran tetap dapat dicatat tanpa slot.</div>
      ) : (
        <div className={ui.scheduleGroups}>
          {JENIS_SLOT.map((jenis) => {
            const slots = daftarSlot.filter((slot) => slot.jenis === jenis);
            if (!slots.length) return null;
            return (
              <section key={jenis} className={ui.scheduleGroup} aria-label={`Sesi ${LABEL_SESI[jenis]}`}>
                <div className={ui.listHeading}><h3>{LABEL_SESI[jenis]}</h3><span>{slots.length} slot</span></div>
                <div className={ui.scheduleCards}>
                  {slots.map((slot) => (
                    <article key={slot.id} className={`${ui.listCard} ${ui.scheduleCard}`} aria-label={`Slot ${slot.jamLabel}`}>
                      <div className={ui.scheduleHead}>
                        <LingkaranIkon nama="jam" warna="hijau" />
                        <div className={ui.scheduleIdentity}>
                          <h3>{slot.jamLabel}</h3>
                          <p className={ui.caption}>{slot.mapel || "Tanpa pelajaran khusus"} · {slot.kelasNama ?? "Semua kelas"}</p>
                        </div>
                        <span className={`lencana ${slot.aktif ? "lencana--hadir" : "lencana--netral"} ${ui.scheduleStatus}`}>
                          {slot.aktif ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <div className={ui.scheduleActions}>
                        <button type="button" className="semester-tombol" disabled={sibuk}
                          aria-label={`${editId === slot.id ? "Tutup formulir" : "Ubah"} slot ${slot.jamLabel}`}
                          aria-expanded={editId === slot.id}
                          onClick={() => editId === slot.id ? setEditId(null) : mulaiUbah(slot)}>
                          <Ikon nama={editId === slot.id ? "tutup" : "pena"} ukuran={16} />
                          <span>{editId === slot.id ? "Tutup" : "Ubah"}</span>
                        </button>
                        <button type="button" className="semester-tombol" disabled={sibuk} onClick={() => void tanganiAktif(slot)}>
                          {slot.aktif ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button type="button" className="semester-tombol semester-tombol--hapus" aria-label={`Hapus slot ${slot.jamLabel}`} disabled={sibuk} onClick={() => void tanganiHapus(slot)}>
                          <Ikon nama="hapus" ukuran={16} /> <span>Hapus</span>
                        </button>
                      </div>

                      {editId === slot.id && (
                        <div className={`formulir ${ui.scheduleForm}`}>
                          {kolomSlot(jenisEdit, setJenisEdit, jamEdit, setJamEdit, mapelEdit, setMapelEdit, kelasEdit, setKelasEdit)}
                          <div className={ui.actions}>
                            <button type="button" className="tombol" onClick={() => void tanganiSimpanUbah()} disabled={sibuk || !jamEdit.trim()}>
                              {sibuk && <Putaran />} {sibuk ? "Menyimpan…" : "Simpan perubahan"}
                            </button>
                            <button type="button" className="tombol tombol-sekunder" disabled={sibuk} onClick={() => setEditId(null)}>Batal</button>
                          </div>
                        </div>
                      )}
                      {pesanTampil(slot.id)}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <Link href="/admin?tab=akun&bagian=kelas" className={`tautan-baris ${ui.scheduleLink}`}>
        <span className={ui.rowLabel}>
          <Ikon nama="santri" ukuran={19} />
          <span>Penautan pengajar–kelas<small className={ui.caption}>Atur kelas yang diajar pada tiap peran.</small></span>
        </span>
        <Ikon nama="chevron-kanan" ukuran={16} />
      </Link>
    </section>
  );
}
