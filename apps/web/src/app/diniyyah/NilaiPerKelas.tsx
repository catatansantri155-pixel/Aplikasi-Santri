"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import PilihCari from "@/components/PilihCari";
import AvatarInisial from "@/components/AvatarInisial";
import { Putaran } from "@/components/Muat";
import type { Santri } from "@/lib/data/santri";
import {
  ambilNilaiHarianSantri, ambilNilaiUjianSantri,
  simpanNilaiHarian, simpanNilaiUjian, LABEL_SEMESTER,
  type SemesterRef, type NilaiHarian, type NilaiUjian,
} from "@/lib/data/diniyyah";
import styles from "../akademik-ui.module.css";

type Nilai = NilaiHarian | NilaiUjian;
type Props = {
  tab: "harian" | "ujian";
  santri: Santri[];
  mapel: string[];
  semester: SemesterRef[];
  semesterAwal: string;
  tanggalAwal: string;
  akun: string | null;
  contoh: boolean;
  admin: boolean;
};

export default function NilaiPerKelas(p: Props) {
  const [kelas, setKelas] = useState(p.santri[0]?.kelasId ?? "");
  const [mapel, setMapel] = useState(p.mapel[0] ?? "");
  const [tanggal, setTanggal] = useState(p.tanggalAwal);
  const [semesterId, setSemesterId] = useState(p.semesterAwal);
  const [awal, setAwal] = useState<Record<string, Nilai>>({});
  const [isi, setIsi] = useState<Record<string, string>>({});
  const [galatBaris, setGalatBaris] = useState<Record<string, string>>({});
  const [pesan, setPesan] = useState("");
  const [galatMuat, setGalatMuat] = useState("");
  const [siap, setSiap] = useState("");
  const [ulang, setUlang] = useState(0);
  const [sibuk, setSibuk] = useState(false);
  const kunciSimpan = useRef(false);
  const daftarKelas = useMemo(() => Array.from(new Map(p.santri.map(s => [s.kelasId, s.kelasNama])).entries()), [p.santri]);
  const anggota = useMemo(() => p.santri.filter(s => s.kelasId === kelas), [p.santri, kelas]);
  const periode = p.tab === "harian" ? tanggal : semesterId;
  const konteks = kelas && p.mapel.includes(mapel) && periode &&
    (p.tab === "harian" || p.semester.some(s => s.id === semesterId))
    ? JSON.stringify([p.tab, kelas, mapel, periode]) : "";
  const siapIsi = !!konteks && siap === konteks;
  const berubah = anggota.filter(s => isi[s.id] !== undefined &&
    isi[s.id].trim() !== "" && (!awal[s.id] || Number(isi[s.id]) !== awal[s.id].nilai));
  const belumSimpan = anggota.some(s => isi[s.id] !== undefined &&
    isi[s.id] !== String(awal[s.id]?.nilai ?? ""));
  const bolehUbah = (n?: Nilai) => !n || p.contoh || p.admin || n.pengisiId === p.akun;

  useEffect(() => {
    let aktif = true;
    setSiap(""); setAwal({}); setIsi({}); setGalatBaris({}); setPesan(""); setGalatMuat("");
    if (!konteks) return;
    // Baca nilai resmi untuk konteks kelas/mapel/periode sebelum membuka input.
    (async () => {
      try {
        const hasil: Record<string, Nilai> = {};
        // Batasi permintaan paralel agar perangkat pengajar tetap responsif.
        for (let i = 0; i < anggota.length; i += 6) {
          await Promise.all(anggota.slice(i, i + 6).map(async s => {
            const nilai = p.tab === "harian"
              ? (await ambilNilaiHarianSantri(s.id)).data
              : (await ambilNilaiUjianSantri(s.id)).data;
            const n = nilai.find(n => n.mapel === mapel &&
              ("tanggal" in n ? n.tanggal === tanggal : n.semesterId === semesterId));
            if (n) hasil[s.id] = n;
          }));
          if (!aktif) return;
        }
        if (aktif) {
          setAwal(hasil);
          setIsi(Object.fromEntries(Object.entries(hasil).map(([id, n]) => [id, String(n.nilai)])));
          setSiap(konteks);
        }
      } catch (e) {
        if (aktif) setGalatMuat(e instanceof Error ? e.message : "Gagal memuat nilai kelas.");
      }
    })();
    return () => { aktif = false; };
  }, [konteks, anggota, mapel, p.tab, tanggal, semesterId, ulang]);

  function ganti(aksi: () => void) {
    if (kunciSimpan.current) return;
    if (belumSimpan && !window.confirm("Ada nilai belum tersimpan. Ganti pilihan dan buang perubahan?")) return;
    aksi();
  }

  async function simpan() {
    if (!siapIsi || kunciSimpan.current || !berubah.length) return;
    const salah = Object.fromEntries(berubah.filter(s => !bolehUbah(awal[s.id]) ||
      !Number.isFinite(Number(isi[s.id])) || Number(isi[s.id]) < 0 || Number(isi[s.id]) > 100)
      .map(s => [s.id, "Nilai harus 0–100 dan dapat diubah oleh akun ini."]));
    if (Object.keys(salah).length) { setGalatBaris(salah); setPesan("Periksa nilai yang ditandai sebelum menyimpan."); return; }
    kunciSimpan.current = true; setSibuk(true); setPesan(""); setGalatBaris({});
    const berhasil: Record<string, Nilai> = {};
    const gagal: Record<string, string> = {};
    try {
      // Gunakan fungsi simpan yang sudah menegakkan hak akses dan kunci unik.
      for (const s of berubah) {
        try {
          const masukan = { santriId: s.id, mapel, nilai: Number(isi[s.id]) };
          const r = p.tab === "harian" ? await simpanNilaiHarian({ ...masukan, tanggal })
            : await simpanNilaiUjian({ ...masukan, semesterId });
          berhasil[s.id] = r.data;
        } catch (e) { gagal[s.id] = e instanceof Error ? e.message : "Gagal menyimpan."; }
      }
      setAwal(lama => ({ ...lama, ...berhasil }));
      setIsi(lama => ({ ...lama, ...Object.fromEntries(Object.entries(berhasil).map(([id,n]) => [id,String(n.nilai)])) }));
      setGalatBaris(gagal);
      setPesan(`${Object.keys(berhasil).length} nilai tersimpan.${Object.keys(gagal).length ? " " + Object.keys(gagal).length + " gagal; isian tetap tersedia untuk dicoba lagi." : ""}`);
    } finally { kunciSimpan.current = false; setSibuk(false); }
  }

  const jumlahTerisi = anggota.filter(s => (isi[s.id] ?? "").trim() !== "").length;
  return <section className={`kartu diniyyah-bagian ${styles.card}`} aria-label="Nilai per kelas">
    <h2>{p.tab === "harian" ? "Nilai harian per kelas" : "Nilai ujian per kelas"}</h2>
    <div className="formulir" style={{maxWidth:"100%"}}>
      <label>Kelas
        <PilihCari ariaLabel="Kelas" nilai={kelas} disabled={sibuk} onUbah={v=>ganti(()=>setKelas(v))} opsi={daftarKelas.map(([nilai,label])=>({nilai,label}))} placeholder="Pilih kelas" />
      </label>
      <label>Mata pelajaran
        <PilihCari ariaLabel="Mata pelajaran" nilai={mapel} disabled={sibuk} onUbah={v=>ganti(()=>setMapel(v))} opsi={p.mapel.map(m=>({nilai:m,label:m}))} placeholder="Pilih mapel" />
      </label>
      {p.tab === "harian" ? <label>Tanggal<input type="date" value={tanggal} disabled={sibuk} onChange={e=>ganti(()=>setTanggal(e.target.value))}/></label>
        : <label>Semester<PilihCari ariaLabel="Semester" nilai={semesterId} disabled={sibuk} onUbah={v=>ganti(()=>setSemesterId(v))} opsi={p.semester.map(s=>({nilai:s.id,label:s.nama+" · "+LABEL_SEMESTER[s.jenis]}))} placeholder="Pilih semester"/></label>}
    </div>
    {!konteks ? <p className={styles.meta}>Pilih kelas, mata pelajaran dan periode untuk mengisi nilai.</p> :
      galatMuat ? <div role="alert">{galatMuat} <button type="button" className="tombol tombol-sekunder" onClick={()=>setUlang(n=>n+1)}>Coba lagi</button></div> :
      !siapIsi ? <p role="status"><Putaran/> Memuat nilai kelas…</p> : <>
      <h3>{daftarKelas.find(([id])=>id===kelas)?.[1]} — {mapel}</h3>
      <p className={styles.meta}>{jumlahTerisi} dari {anggota.length} santri terisi · {berubah.length} perubahan</p>
      <progress style={{width:"100%"}} value={jumlahTerisi} max={Math.max(1,anggota.length)} aria-label="Progres nilai kelas"/>
      <div className={styles.nilaiKelasDaftar}>
        {anggota.map(s=><div className={styles.nilaiKelasBaris} key={s.id}>
          <div className={styles.nilaiKelasIdentitas}>
            <AvatarInisial nama={s.nama} ukuran="kecil"/>
            <div><strong>{s.nama}</strong><div className={styles.meta}>Ayah/Wali: {s.namaAyahWali}</div>
              {awal[s.id] && <div className={styles.meta}>Tersimpan: {awal[s.id].nilai}</div>}
              {galatBaris[s.id] && <div role="alert">{galatBaris[s.id]}</div>}
            </div>
          </div>
          <input aria-label={"Nilai "+s.nama} type="number" inputMode="decimal" min={0} max={100} step="0.5" placeholder="0–100"
            disabled={sibuk || !bolehUbah(awal[s.id])} value={isi[s.id]??""} onChange={e=>{const v=e.target.value;setIsi(lama=>({...lama,[s.id]:v}));}} />
        </div>)}
      </div>
      <p className={styles.meta}>Nilai kosong dilewati. Hanya nilai baru atau yang diubah akan disimpan. Nilai milik pengajar lain tidak dapat diubah.</p>
      <button className="tombol" type="button" disabled={sibuk || !berubah.length} onClick={()=>void simpan()}>{sibuk ? <><Putaran/> Menyimpan…</> : "SIMPAN "+berubah.length+" NILAI"}</button>
      {pesan && <p className={styles.gradeFeedback} role="status">{pesan}</p>}
      </>}
  </section>;
}
