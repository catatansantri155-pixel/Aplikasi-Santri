"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import BerandaMonitoring from "@/components/BerandaMonitoring";
import AvatarInisial from "@/components/AvatarInisial";
import { Ikon } from "@/components/Ikon";
import { RangkaDaftar } from "@/components/Muat";
import {
  ambilDaftarSantri,
  supabaseTerhubung,
  type Santri,
} from "@/lib/data/santri";
import { ambilProfilLogin, type ProfilLogin } from "@/lib/sesi";

/** Beranda adalah pintu masuk modul, bukan tempat riwayat aktivitas.
 * Daftar santri digunakan untuk pencarian dan tautan anak wali (RLS tetap berlaku).
 * Detail setoran, kehadiran, catatan, dan riwayat lainnya tetap di modul asal.
 */
export default function HalamanBeranda() {
  const modeContoh = !supabaseTerhubung();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [memuatProfil, setMemuatProfil] = useState(!modeContoh);
  const [memuatData, setMemuatData] = useState(true);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  const [santri, setSantri] = useState<Santri[]>([]);

  useEffect(() => {
    if (modeContoh) return;
    let aktif = true;
    ambilProfilLogin()
      .then((p) => { if (aktif) setProfil(p); })
      .catch(() => { if (aktif) setProfil(null); })
      .finally(() => { if (aktif) setMemuatProfil(false); });
    return () => { aktif = false; };
  }, [modeContoh]);

  useEffect(() => {
    if (!modeContoh && !profil) return;
    let aktif = true;
    setMemuatData(true);
    setGalat(false);
    // Jangan membuat request lintas modul hanya untuk memuat Beranda.
    ambilDaftarSantri()
      .then((daftar) => {
        if (!modeContoh && daftar.sumberContoh)
          throw new Error("Data produksi belum tersedia");
        if (aktif) setSantri(daftar.data);
      })
      .catch(() => {
        if (aktif) {
          setSantri([]);
          setGalat(true);
        }
      })
      .finally(() => { if (aktif) setMemuatData(false); });
    return () => { aktif = false; };
  }, [modeContoh, profil, percobaan]);

  const identitas = modeContoh
    ? { nama: "Pengguna Contoh", peran: "admin" as const }
    : profil;
  const wali = identitas?.peran === "wali";
  const sedangMemuatSantri = memuatProfil || (!!identitas && memuatData);
  const ulangi = () => setPercobaan((n) => n + 1);

  return (
    <BerandaMonitoring
      profil={identitas}
      memuatProfil={memuatProfil}
      memuatData={sedangMemuatSantri}
      modeContoh={modeContoh}
      santri={santri}
      galat={galat}
      onMuatUlang={ulangi}
    >
      {wali && (
        <section aria-labelledby="judul-anak-beranda">
          <div className="beranda-kepala-seksi">
            <h2 id="judul-anak-beranda">Anak Saya</h2>
          </div>
          {sedangMemuatSantri ? (
            <RangkaDaftar jumlah={1} />
          ) : galat ? (
            <div className="kartu" role="alert">
              <p>Daftar anak belum berhasil dimuat.</p>
              <button type="button" className="tombol tombol-sekunder" onClick={ulangi}>
                Coba lagi
              </button>
            </div>
          ) : santri.length === 0 ? (
            <div className="kartu">
              <h2>Belum ada anak tertaut</h2>
              <p>Hubungi admin pondok untuk menautkan akun ini ke data anak Anda.</p>
            </div>
          ) : (
            <div className="beranda-daftar-anak">
              {santri.map((s) => (
                <Link className="baris-daftar" key={s.id} href={`/santri/${s.id}`}>
                  <AvatarInisial nama={s.nama} ukuran="kecil" />
                  <span className="baris-teks">
                    <strong className="baris-judul">{s.nama}</strong>
                    <span className="baris-ket">{s.kelasNama}</span>
                  </span>
                  <Ikon nama="chevron-kanan" ukuran={17} />
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </BerandaMonitoring>
  );
}
