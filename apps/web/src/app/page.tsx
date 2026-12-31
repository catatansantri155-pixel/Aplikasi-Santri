"use client";

import { tujuan } from "@/lib/draf-absensi";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BerandaMonitoring from "@/components/BerandaMonitoring";
import KartuGalat from "@/components/KartuGalat";
import { PenandaMuat } from "@/components/Muat";
import { PESAN_GALAT_SESI } from "@/lib/jaringan";
import {
  ambilDaftarSantri,
  supabaseTerhubung,
  type Santri,
} from "@/lib/data/santri";
import { periksaProfilLogin, type ProfilLogin } from "@/lib/sesi";

/** Beranda adalah pintu masuk modul, bukan tempat riwayat aktivitas.
 * Daftar santri hanya digunakan untuk pencarian eksplisit (RLS tetap berlaku).
 * Wali membuka data pribadi anak melalui modul Santri atau navigasi bawah.
 * Detail setoran, kehadiran, catatan, dan riwayat lainnya tetap di modul asal.
 */
let sudahDiperiksa = false;

export default function HalamanBeranda() {
  const router = useRouter();
  const modeContoh = !supabaseTerhubung();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [memuatProfil, setMemuatProfil] = useState(!modeContoh);
  const [memuatData, setMemuatData] = useState(false);
  const [mulaiCari, setMulaiCari] = useState(false);
  const [galatProfil, setGalatProfil] = useState(false);
  const [ulangProfil, setUlangProfil] = useState(0);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  const [santri, setSantri] = useState<Santri[]>([]);

  useEffect(() => {
    let aktif = true;
    setMemuatProfil(!modeContoh);
    setGalatProfil(false);
    periksaProfilLogin()
      .then((r) => { if (aktif) { setProfil(r.profil);
        if (!sudahDiperiksa && (r.profil || modeContoh)) {
          sudahDiperiksa = true;
          const awal = window.performance.getEntriesByType("navigation")[0]?.name;
          const path = awal && new URL(awal).pathname;
          const lanjut = tujuan(r.profil?.id ?? "profil-contoh-admin");
          if (lanjut && (path === "/" || path === "/login")) router.replace(lanjut);
        }
        setGalatProfil(r.status === "gagal"); } })
      .finally(() => { if (aktif) setMemuatProfil(false); });
    return () => { aktif = false; };
  }, [modeContoh, ulangProfil, router]);

  useEffect(() => {
    if (!mulaiCari || (!modeContoh && !profil)) return;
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
  }, [modeContoh, profil, percobaan, mulaiCari]);

  const identitas = modeContoh
    ? (profil ?? { nama: "Pengguna Contoh", peran: "admin" as const })
    : profil;
  const sedangMemuatSantri = memuatProfil || (!!identitas && memuatData);
  const ulangi = () => setPercobaan((n) => n + 1);

  if (galatProfil) return <KartuGalat pesan={PESAN_GALAT_SESI} onCobaLagi={() => setUlangProfil(n => n + 1)} />;
  if (memuatProfil) return <PenandaMuat teks="Memuat beranda…" />;
  return (
    <BerandaMonitoring
      profil={identitas}
      memuatProfil={memuatProfil}
      memuatData={sedangMemuatSantri}
      modeContoh={modeContoh}
      santri={santri}
      galat={galat}
      onMuatUlang={ulangi}
      onMulaiCari={() => setMulaiCari(true)}
    />
  );
}
