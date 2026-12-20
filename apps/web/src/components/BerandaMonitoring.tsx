"use client";
import { Putaran } from "@/components/Muat";
import PanduanAplikasi from "@/components/PanduanAplikasi";

import { useMemo, useState } from "react";
import Link from "next/link";
import BannerMotivasi from "@/components/BannerMotivasi";
import BannerUtamaBeranda from "@/components/BannerUtamaBeranda";
import InformasiPondok from "@/components/InformasiPondok";
import { Ikon } from "@/components/Ikon";
import { cariDiBeranda, menuUtamaBeranda, menuTampilBeranda, gambarMenu } from "@/lib/beranda";
import { aturPeranAktif, type ProfilLogin } from "@/lib/sesi";
import { peranPemilikModul, type KunciModul } from "@/lib/akses";
import type { Santri } from "@/lib/data/santri";

export interface StatistikBeranda {
  santri: number;
  kehadiran: number;
  setoran: number;
  catatan: number;
  olahraga: number;
}

interface Props {
  profil:
    | (Pick<ProfilLogin, "nama" | "peran"> &
        Partial<Pick<ProfilLogin, "semuaPeran">> & { id?: string })
    | null;
  memuatProfil: boolean;
  memuatData: boolean;
  modeContoh: boolean;
  santri: Santri[];
  galat: boolean;
  onMuatUlang: () => void;
}


export default function BerandaMonitoring({
  profil,
  memuatProfil,
  memuatData,
  modeContoh,
  santri,
  galat,
  onMuatUlang,
}: Props) {
  const [pencarian, setPencarian] = useState("");
  // Menu gabungan: modul semua peran yang dimiliki tampil.
  const semuaPeran = profil?.semuaPeran ?? (profil ? [profil.peran] : null);
  const modul = useMemo(
    () => menuUtamaBeranda(semuaPeran),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [semuaPeran?.join(",")],
  );
  const menuTampil = useMemo(
    () => menuTampilBeranda(semuaPeran),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [semuaPeran?.join(",")],
  );
  const pindahKePemilik = (modulKlik: KunciModul) => {
    const pemilik = peranPemilikModul(semuaPeran, profil?.peran, modulKlik);
    if (pemilik && pemilik !== profil?.peran) aturPeranAktif(pemilik);
  };
  const hasil = useMemo(
    () => cariDiBeranda(pencarian, modul, santri),
    [pencarian, modul, santri],
  );
  const adaPencarian = pencarian.trim().length > 0;
  const wali = profil?.peran === "wali";

  return (
    <div className="beranda-monitoring">
      <div className="beranda-desktop-judul">
        <div>
          <span>RUANG KERJA PONDOK</span>
          <h1>Dashboard pondok</h1>
          <p>Kelola kegiatan dan pantau perkembangan santri.</p>
        </div>
      </div>
      <section
        className="beranda-hero"
        aria-label="Monitoring Santri Minhajus Sunnah"
      >
        <div className="beranda-profil">
          <div className="beranda-identitas">
            <p>Assalamu&rsquo;alaikum,</p>
            <strong>
              {memuatProfil ? (
                <>
                  <Putaran ukuran={14} /> Memuat akun…
                </>
              ) : (
                (profil?.nama ?? "Selamat datang")
              )}
            </strong>
          </div>
        </div>

        <div className="beranda-cari">
          <Ikon nama="cari" ukuran={21} />
          <input
            type="search"
            value={pencarian}
            onChange={(e) => setPencarian(e.target.value)}
            placeholder="Cari santri atau modul…"
            aria-label="Cari santri atau modul"
            aria-controls={adaPencarian ? "hasil-cari-beranda" : undefined}
            autoComplete="off"
          />
        </div>

        {adaPencarian && (
          <section
            id="hasil-cari-beranda"
            className="beranda-hasil-cari"
            aria-label="Hasil pencarian"
          >
            <div className="hasil-cari-kepala">
              <strong>Hasil pencarian</strong>
              <button type="button" onClick={() => setPencarian("")}>
                Tutup
              </button>
            </div>
            <p className="hasil-cari-status" role="status">
              {hasil.modul.length} modul · {hasil.santri.length} santri
              {memuatData ? (
                <>
                  {" · "}
                  <Putaran ukuran={12} /> Memuat data santri…
                </>
              ) : (
                ""
              )}
            </p>
            {hasil.modul.length > 0 && (
              <div className="hasil-cari-kelompok">
                <h2>Modul</h2>
                {hasil.modul.map((m) => (
                  <Link key={m.href} href={m.href} onClick={() => pindahKePemilik(m.modul)}>
                    <Ikon nama={m.ikon} ukuran={18} />
                    <span>{m.label}</span>
                    <Ikon nama="chevron-kanan" ukuran={14} />
                  </Link>
                ))}
              </div>
            )}
            {hasil.santri.length > 0 && (
              <div className="hasil-cari-kelompok">
                <h2>{wali ? "Anak Anda" : "Santri"}</h2>
                {hasil.santri.slice(0, 5).map((s) => (
                  <Link key={s.id} href={`/santri/${s.id}`}>
                    <Ikon nama="santri" ukuran={18} />
                    <span>
                      {s.nama}
                      <small>{s.kelasNama}</small>
                    </span>
                    <Ikon nama="chevron-kanan" ukuran={14} />
                  </Link>
                ))}
                {hasil.santri.length > 5 && (
                  <Link href="/santri">
                    Buka daftar santri <Ikon nama="chevron-kanan" ukuran={14} />
                  </Link>
                )}
              </div>
            )}
            {!memuatData &&
              hasil.modul.length === 0 &&
              hasil.santri.length === 0 && (
                <p className="hasil-cari-kosong">
                  Tidak ada hasil yang cocok. Coba nama santri atau modul
                  lainnya.
                </p>
              )}
            {galat && (
              <p className="hasil-cari-kosong">
                Data santri belum berhasil dimuat. Pencarian modul tetap
                tersedia.{" "}
                <button className="aksi-ringkas" type="button" onClick={onMuatUlang}>
                  Coba lagi
                </button>
              </p>
            )}
          </section>
        )}

        <BannerUtamaBeranda />
      </section>

      <div className="beranda-isi">
        {!modeContoh && (
          <PanduanAplikasi
            profil={profil}
            siap={!memuatProfil}
          />
        )}
        {modeContoh && (
          <p className="beranda-mode-contoh">
            Mode contoh · Seluruh angka berasal dari data latihan.
          </p>
        )}
        {!memuatProfil && !profil && (
          <p className="pesan-galat" role="alert">
            Profil akun belum tersedia. Hubungi admin untuk menyiapkan akses
            Anda.
          </p>
        )}
        <section
          className="beranda-modul-panel"
          aria-labelledby="judul-menu-beranda"
        >
          <div className="beranda-kepala-seksi">
            <h2 id="judul-menu-beranda">Menu Utama</h2>
            <Link
              href="/lainnya"
              className="aksi-ringkas"
              data-panduan="lainnya"
            >
              Lihat semua{" "}
              <Ikon nama="chevron-kanan" ukuran={14} />
            </Link>
          </div>
          <div className="beranda-menu" data-jumlah={menuTampil.length + 1}>
            {memuatProfil
              ? Array.from({ length: 8 }, (_, i) => (
                  <div
                    key={i}
                    className="beranda-menu-skeleton"
                    aria-hidden="true"
                  />
                ))
              : menuTampil.map((m) => (
                  <Link
                    key={m.href}
                    href={m.href}
                    onClick={() => pindahKePemilik(m.modul)}
                    className="beranda-menu-item"
                    data-panduan={`menu:${m.href}`}
                  >
                    {/* Gambar 3D asli dari versi sebelumnya; label menjadi nama aksesibel. */}
                    {}
                    <span className="beranda-menu-lingkaran">
                      <img className="beranda-menu-gambar" src={gambarMenu(m)} alt="" width={72} height={72} />
                    </span>
                    <span className="beranda-menu-label">
                      {m.label}
                      <small className="beranda-menu-keterangan">
                        {m.keterangan}
                      </small>
                    </span>
                  </Link>
                ))}
            {!memuatProfil && profil && (
              <Link href="/lainnya" className="beranda-menu-item" data-panduan="menu:/lainnya">
                <span className="beranda-menu-lingkaran"><img className="beranda-menu-gambar" src="/images/fitur/lainnya.webp" alt="" width={72} height={72} /></span>
                <span className="beranda-menu-label">Lainnya</span>
              </Link>
            )}
          </div>
        </section>

        <BannerMotivasi admin={profil?.peran === "admin"} />
        {profil && <InformasiPondok ringkas peran={profil.peran} />}
      </div>
    </div>
  );
}
