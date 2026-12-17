"use client";

import { useEffect, useState } from "react";
import BerandaMonitoring from "@/components/BerandaMonitoring";
import {
  ambilDaftarSantri,
  supabaseTerhubung,
  type Santri,
} from "@/lib/data/santri";
import { ambilProfilLogin, type ProfilLogin } from "@/lib/sesi";

/** Beranda adalah pintu masuk modul, bukan tempat riwayat aktivitas.
 * Daftar santri hanya digunakan untuk pencarian eksplisit (RLS tetap berlaku).
 * Wali membuka data pribadi anak melalui modul Santri atau navigasi bawah.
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
    />
  );
}
