"use client";
import ui from "../pendukung-ui.module.css";
import { Ikon } from "@/components/Ikon";
import { PenandaMuat } from "@/components/Muat";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import PenjagaModul from "@/components/PenjagaModul";
import { modulBeranda } from "@/lib/beranda";
import { fiturTambahan } from "@/lib/fitur-tambahan";
import { ambilProfilLogin } from "@/lib/sesi";
import { supabaseTerhubung } from "@/lib/data/santri";
import type { Peran } from "@/lib/peran";
export default function Lainnya() {
  const [peran, setPeran] = useState<Peran | null>(
    !supabaseTerhubung() ? "admin" : null,
  );
  const [galat, setGalat] = useState("");
  const [cari, setCari] = useState("");
  useEffect(() => {
    let hidup = true;
    if (supabaseTerhubung())
      ambilProfilLogin()
        .then((p) => {
          if (hidup) {
            setPeran(p?.peran ?? null);
            if (!p)
              setGalat(
                "Profil belum dapat dimuat. Silakan muat ulang halaman.",
              );
          }
        })
        .catch(() => {
          if (hidup)
            setGalat("Akses belum dapat dimuat. Silakan muat ulang halaman.");
        });
    return () => {
      hidup = false;
    };
  }, []);
  const kelompok = [
    {
      judul: "Fitur tambahan",
      items: fiturTambahan(peran).map((f) => ({
        ...f,
        gambar: `/images/fitur/${f.gambar}.webp`,
      })),
    },
    {
      judul: "Modul pondok",
      items: modulBeranda(peran).map((m) => ({
        href: m.href,
        label: m.label,
        gambar: `/images/menu/${m.modul === "laporan" ? "rekap" : m.modul}.webp`,
      })),
    },
  ];
  const hasil = kelompok.map(k => ({...k, items:k.items.filter(f=>f.label.toLocaleLowerCase("id-ID").includes(cari.trim().toLocaleLowerCase("id-ID")))}));
  return (
    <PenjagaModul modul="menu">
      <div className={`${ui.root} ${ui.menu}`}>
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Lainnya</h1>
      <p className="subjudul">Temukan fitur yang tersedia untuk akun Anda.</p></div></header>
      {!peran &&
        (galat ? (
          <p role="status">{galat}</p>
        ) : (
          <PenandaMuat teks="Memuat akses akun…" />
        ))}
      {peran && <div className={ui.menuSearch}><label>Cari fitur<input type="search" placeholder="Nama fitur atau modul" value={cari} onChange={e=>setCari(e.target.value)} /></label>{cari && <button type="button" className="tombol tombol-sekunder" onClick={()=>setCari("")}>Reset</button>}</div>}
      {peran && hasil.every(k=>!k.items.length) && <p className="informasi-kosong" role="status">Tidak ada fitur yang cocok.</p>}
      {hasil.filter(k=>k.items.length>0).map((k) => (
        <section className="fitur-kelompok" key={k.judul}>
          <h2>{k.judul}</h2>
          <div className="fitur-bulat-kisi">
            {k.items.map((f) => (
              <Link className="fitur-bulat" key={f.href} href={f.href}>
                <span>
                  <Image src={f.gambar} alt="" width={120} height={120} />
                </span>
                <strong>{f.label}</strong>
                <Ikon nama="chevron-kanan" ukuran={15} />
              </Link>
            ))}
          </div>
        </section>
      ))}
      </div>
    </PenjagaModul>
  );
}
