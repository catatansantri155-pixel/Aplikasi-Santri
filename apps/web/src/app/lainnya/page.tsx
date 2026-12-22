"use client";
import ui from "../pendukung-ui.module.css";
import { Ikon } from "@/components/Ikon";
import { RangkaDaftar } from "@/components/Muat";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import PenjagaModul from "@/components/PenjagaModul";
import { gambarMenu, modulBeranda } from "@/lib/beranda";
import { fiturTambahan } from "@/lib/fitur-tambahan";
import { ambilProfilLogin, aturPeranAktif } from "@/lib/sesi";
import { peranPemilikModul, type KunciModul } from "@/lib/akses";
import { supabaseTerhubung } from "@/lib/data/santri";
import type { Peran } from "@/lib/peran";
export default function Lainnya() {
  const [peran, setPeran] = useState<Peran | null>(
    !supabaseTerhubung() ? "admin" : null,
  );
  const [semuaPeran, setSemuaPeran] = useState<Peran[] | null>(
    !supabaseTerhubung() ? ["admin"] : null,
  );
  const [galat, setGalat] = useState("");
  const [cari, setCari] = useState("");
  useEffect(() => {
    let hidup = true;
    ambilProfilLogin()
        .then((p) => {
          if (hidup) {
            if (!supabaseTerhubung() && !p) return;
            setPeran(p?.peran ?? null);
            setSemuaPeran(p?.semuaPeran ?? null);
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
      items: fiturTambahan(semuaPeran).map((f) => ({
        ...f,
        gambar: `/images/fitur/${f.gambar}.webp`,
      })),
    },
    {
      judul: "Modul pondok",
      items: modulBeranda(semuaPeran).map((m) => ({
        href: m.href,
        label: m.label,
        gambar: gambarMenu(m),
        akses: m.modul,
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
          <div className="informasi-kosong" role="alert"><strong>Akses belum dapat dimuat</strong><p>{galat}</p><button type="button" className="tombol tombol-sekunder" onClick={()=>window.location.reload()}>Muat ulang</button></div>
        ) : (
          <div role="status" aria-label="Memuat akses akun" aria-busy="true"><RangkaDaftar jumlah={4} /></div>
        ))}
      {peran && <div className={ui.menuSearch}><label>Cari fitur<input type="search" placeholder="Nama fitur atau modul" value={cari} onChange={e=>setCari(e.target.value)} /></label>{cari && <button type="button" className="tombol tombol-sekunder" onClick={()=>setCari("")}>Reset</button>}</div>}
      {peran && cari.trim() && <p className={ui.searchResult} role="status">{hasil.reduce((total,k)=>total+k.items.length,0)} fitur ditemukan</p>}
      {peran && hasil.every(k=>!k.items.length) && <div className="informasi-kosong" role="status"><Ikon nama="cari" ukuran={28} /><strong>Tidak ada fitur yang cocok.</strong><p>Coba nama fitur atau modul lainnya.</p><button type="button" className="tombol tombol-sekunder" onClick={()=>setCari("")}>Tampilkan semua fitur</button></div>}
      {hasil.filter(k=>k.items.length>0).map((k) => (
        <section className="fitur-kelompok" key={k.judul}>
          <h2>{k.judul}</h2>
          <div className="fitur-bulat-kisi">
            {k.items.map((f) => (
              <Link className="fitur-bulat" key={f.href} href={f.href} onClick={() => {
                const pemilik = peranPemilikModul(semuaPeran, peran, f.akses as KunciModul);
                if (pemilik && pemilik !== peran) aturPeranAktif(pemilik);
              }}>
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
