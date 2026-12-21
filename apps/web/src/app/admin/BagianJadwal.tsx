"use client";
import ui from "../akun-admin-ui.module.css";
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

const JENIS_SLOT: SesiKehadiran[] = ["hifzh", "diniyyah", "ekstrakurikuler"];

export default function BagianJadwal() {
  const [daftarSlot, setDaftarSlot] = useState<JadwalSesi[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  // Formulir slot baru
  const [jenisBaru, setJenisBaru] = useState<SesiKehadiran>("diniyyah");
  const [jamBaru, setJamBaru] = useState("");
  const [mapelBaru, setMapelBaru] = useState("");

  // Formulir ubah slot (satu baris pada satu waktu)
  const [editId, setEditId] = useState<string | null>(null);
  const [jenisEdit, setJenisEdit] = useState<SesiKehadiran>("diniyyah");
  const [jamEdit, setJamEdit] = useState("");
  const [mapelEdit, setMapelEdit] = useState("");

  const muat = useCallback(async () => {
    setGalatMuat(null);
    try {
      const hasil = await ambilSemuaJadwalSesi();
      setDaftarSlot(hasil.data);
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
    setPesan(null);
    setSibuk(true);
    try {
      const hasil = await tambahJadwalSesi({
        jenis: jenisBaru,
        jamLabel: jamBaru,
        mapel: mapelBaru.trim() || null,
      });
      setPesan(
        `Slot tersimpan: ${LABEL_SESI[hasil.data.jenis]} · ${hasil.data.jamLabel}` +
          (hasil.data.mapel ? ` · ${hasil.data.mapel}` : "") +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      setJamBaru("");
      setMapelBaru("");
      await muat();
    } catch (e: unknown) {
      setPesan(e instanceof Error ? e.message : "Gagal menambah slot.");
    } finally {
      setSibuk(false);
    }
  }

  function mulaiUbah(slot: JadwalSesi) {
    setEditId(slot.id);
    setJenisEdit(slot.jenis);
    setJamEdit(slot.jamLabel);
    setMapelEdit(slot.mapel ?? "");
    setPesan(null);
  }

  async function tanganiSimpanUbah() {
    if (!editId) return;
    setPesan(null);
    setSibuk(true);
    try {
      const hasil = await ubahJadwalSesi(editId, {
        jenis: jenisEdit,
        jamLabel: jamEdit,
        mapel: mapelEdit.trim() || null,
      });
      setPesan(
        `Perubahan slot tersimpan: ${LABEL_SESI[hasil.data.jenis]} · ${hasil.data.jamLabel}` +
          (hasil.data.mapel ? ` · ${hasil.data.mapel}` : "") +
          ".",
      );
      setEditId(null);
      await muat();
    } catch (e: unknown) {
      setPesan(e instanceof Error ? e.message : "Gagal mengubah slot.");
    } finally {
      setSibuk(false);
    }
  }

  async function tanganiAktif(slot: JadwalSesi) {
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
        `Hapus slot ${LABEL_SESI[slot.jenis]} · ${slot.jamLabel}${slot.mapel ? ` · ${slot.mapel}` : ""}? Kehadiran lama pada slot ini tetap tersimpan (tanpa slot). Bila slot hanya tidak dipakai lagi, nonaktifkan saja.`,
      )
    ) {
      return;
    }
    setPesan(null);
    setSibuk(true);
    try {
      await hapusJadwalSesi(slot.id);
      setPesan(`Slot ${slot.jamLabel} dihapus.`);
      await muat();
    } catch (e: unknown) {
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
  ) => (
    <>
      <label>
        Jenis sesi
        <select
          className="masukan"
          value={jenis}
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
        Jam
        <input
          type="text"
          className="masukan"
          value={jam}
          onChange={(e) => setJam(e.target.value)}
          placeholder="Mis. 07.00-08.00 atau Ba'da Subuh"
        />
      </label>
      <label>
        Mapel / pelajaran
        <input
          type="text"
          className="masukan"
          value={mapel}
          onChange={(e) => setMapel(e.target.value)}
          placeholder="Mis. Nahwu (boleh kosong)"
        />
      </label>
    </>
  );

  return (
    <section className="admin-bagian admin-panel-v2">
      <h2>Kelola slot jadwal</h2>
      <p>
        Slot jam pelajaran per sesi dan mapel/pelajaran. Kehadiran
        dicatat per slot, jadi guru yang berbeda per pelajaran
        mengisi slotnya masing-masing. Slot nonaktif hilang dari
        pilihan kehadiran, kehadiran lamanya tetap utuh.
      </p>
      {galatMuat && (
        <KartuGalat pesan={galatMuat} onCobaLagi={() => void muat()} />
      )}
      <details className={ui.editor} id="tambah-slot">
        <summary>
          <span>
            <Ikon nama="jam" ukuran={18} /> Tambah slot baru
          </span>
          <Ikon nama="chevron-kanan" ukuran={17} />
        </summary>
        <div className="formulir" style={{ maxWidth: "100%" }}>
          {kolomSlot(jenisBaru, setJenisBaru, jamBaru, setJamBaru, mapelBaru, setMapelBaru)}
          <button
            type="button"
            className="tombol"
            onClick={() => void tanganiTambah()}
            disabled={sibuk || !jamBaru.trim()}
          >
            {sibuk && <Putaran />} {sibuk ? "Menyimpan…" : "Tambah slot"}
          </button>
        </div>
      </details>
      {pesan && !editId && (
        <p className={ui.feedback} role="status">
          {pesan}
        </p>
      )}

      <div className={ui.listHeading}>
        <h3>Daftar slot</h3>
        <span>{daftarSlot.length} slot</span>
      </div>
      {memuat ? (
        <RangkaKartu />
      ) : daftarSlot.length === 0 ? (
        <p>
          Belum ada slot jadwal. Tambahkan slot pertama lewat formulir
          di atas — selama belum ada, kehadiran dicatat tanpa slot.
        </p>
      ) : (
        <div className="daftar-tumpuk">
          {daftarSlot.map((slot) => (
            <div key={slot.id} className={ui.listCard}>
              <div className="baris-daftar semester-baris">
                <LingkaranIkon nama="jam" warna="biru" />
                <span className="baris-teks">
                  <span className="baris-judul">
                    {slot.jamLabel}
                    {slot.mapel ? ` · ${slot.mapel}` : ""}
                  </span>
                  <span className="baris-ket">
                    Sesi {LABEL_SESI[slot.jenis]}
                  </span>
                </span>
                <div className="semester-footer">
                  <span
                    className={`lencana ${slot.aktif ? "lencana--hadir" : "lencana--netral"}`}
                  >
                    {slot.aktif ? "Aktif" : "Nonaktif"}
                  </span>
                  <span className="semester-aksi">
                    <button
                      type="button"
                      className="semester-tombol"
                      aria-label={`${editId === slot.id ? "Tutup formulir" : "Ubah"} slot ${slot.jamLabel}`}
                      aria-expanded={editId === slot.id}
                      onClick={() =>
                        editId === slot.id ? setEditId(null) : mulaiUbah(slot)
                      }
                    >
                      <Ikon
                        nama={editId === slot.id ? "tutup" : "pena"}
                        ukuran={18}
                      />{" "}
                      <span>{editId === slot.id ? "Tutup" : "Ubah"}</span>
                    </button>
                    <button
                      type="button"
                      className="semester-tombol"
                      disabled={sibuk}
                      onClick={() => void tanganiAktif(slot)}
                    >
                      <span>{slot.aktif ? "Nonaktifkan" : "Aktifkan"}</span>
                    </button>
                    <button
                      type="button"
                      className="semester-tombol semester-tombol--hapus"
                      aria-label={`Hapus slot ${slot.jamLabel}`}
                      title="Hapus slot"
                      disabled={sibuk}
                      onClick={() => void tanganiHapus(slot)}
                    >
                      <Ikon nama="hapus" ukuran={18} /> <span>Hapus</span>
                    </button>
                  </span>
                </div>
              </div>

              {editId === slot.id && (
                <div
                  className="formulir"
                  style={{ maxWidth: "100%", marginTop: 10 }}
                >
                  {kolomSlot(jenisEdit, setJenisEdit, jamEdit, setJamEdit, mapelEdit, setMapelEdit)}
                  {pesan && (
                    <p className={ui.feedback} role="status">
                      {pesan}
                    </p>
                  )}
                  <div className={ui.actions}>
                    <button
                      type="button"
                      className="tombol"
                      onClick={() => void tanganiSimpanUbah()}
                      disabled={sibuk || !jamEdit.trim()}
                    >
                      {sibuk && <Putaran />}{" "}
                      {sibuk ? "Menyimpan…" : "Simpan perubahan"}
                    </button>
                    <button
                      type="button"
                      className="tombol tombol-sekunder"
                      onClick={() => setEditId(null)}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="catatan-kaki">
        Pengajar hanya melihat santri kelas tautannya pada tiap slot —
        penautan pengajar–kelas diatur di tab Akun, menu Penautan
        Pengajar–Kelas.
      </p>
    </section>
  );
}
