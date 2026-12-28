"use client";
import KartuGalat from "@/components/KartuGalat";
import { PESAN_GALAT_SESI } from "@/lib/jaringan";
import ui from "../akun-admin-ui.module.css";
import { RangkaKartu, Putaran } from "@/components/Muat";

/**
 * Halaman Akun — profil pengguna yang login: avatar inisial besar,
 * nama, peran, surel, penjelasan hak akses peran dalam bahasa polos,
 * dan tombol Keluar (mekanisme sesi bersama lib/sesi.ts:
 * keluarDariSesi). Sejak revisi biru 3 Nov 2026, tombol Keluar
 * HANYA ada di halaman ini — kerangka (kepala & sidebar) hanya
 * menampilkan blok identitas yang menaut ke sini.
 *
 * Boleh dibuka semua peran yang login (modul "akun" di peta akses =
 * semua peran); isinya hanya data profil sendiri. MODE CONTOH tidak
 * punya sesi asli, jadi yang tampil kartu penjelasan mode contoh.
 *
 * Bagian "Ubah kata sandi" (4 Nov 2026): semua peran yang masuk
 * dapat mengganti sandinya sendiri lewat supabase.auth.updateUser —
 * melengkapi alur lupa sandi untuk pengguna yang masih bisa masuk.
 */
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PenandaTahap from "@/components/PenandaTahap";
import PenjagaModul from "@/components/PenjagaModul";
import AvatarInisial from "@/components/AvatarInisial";
import AvatarProfil from "@/components/AvatarProfil";
import FotoProfil from "@/components/FotoProfil";
import KolomSandi from "@/components/KolomSandi";
import { Ikon } from "@/components/Ikon";
import { buatKlienBrowser } from "@/lib/supabase/client";
import {
  bacaTampilan,
  terapkanTampilan,
  type PilihanTampilan,
} from "@/lib/tampilan";
import { LABEL_PERAN, RINGKASAN_PERAN, type Peran } from "@/lib/peran";
import { supabaseTerhubung } from "@/lib/data/santri";
import { periksaProfilLogin, aturPeranAktif, keluarDariSesi, type ProfilLogin } from "@/lib/sesi";

export default function HalamanAkun() {
  return (
    <PenjagaModul modul="akun">
      <IsiAkun />
    </PenjagaModul>
  );
}

/**
 * Pengaturan tampilan (arahan user 4 Nov 2026: slot nav Menu diganti
 * Akun, dan di Akun "ada banyak pengaturan — mode malam dan mode
 * siang, atur sandi, atur ini itu seluruhnya"). Mode Terang/Gelap &
 * ukuran teks adalah preferensi PERANGKAT (lib/tampilan.ts):
 * diterapkan seketika ke seluruh aplikasi dan tersimpan di
 * localStorage, berlaku juga sebelum masuk.
 */
function BagianPengaturan() {
  const [tampilan, setTampilan] = useState<PilihanTampilan>({
    tema: "terang",
    ukuranTeks: "standar",
  });

  useEffect(() => {
    setTampilan(bacaTampilan());
  }, []);

  function ubah(patch: Partial<PilihanTampilan>) {
    const baru = { ...tampilan, ...patch };
    setTampilan(baru);
    terapkanTampilan(baru);
  }

  return (
    <>
      {/* Judul bagian polos prototipe di LUAR kartu; baris berisi
          label + segmen kecil, tanpa keterangan dan tanpa ikon. */}
      <h2 className="judul-bagian">Tampilan</h2>
      <section className="akun-pengaturan-v2">
        <div className="baris-atur">
          <span className="atur-label"><Ikon nama="matahari" ukuran={18} /> Mode tampilan</span>
          <span
            className="segmen segmen--kecil"
            role="group"
            aria-label="Mode tampilan"
          >
            <button
              type="button"
              aria-pressed={tampilan.tema === "terang"}
              onClick={() => ubah({ tema: "terang" })}
            >
              <Ikon nama="matahari" ukuran={16} /> Terang
            </button>
            <button
              type="button"
              aria-pressed={tampilan.tema === "gelap"}
              onClick={() => ubah({ tema: "gelap" })}
            >
              <Ikon nama="bulan" ukuran={16} /> Gelap
            </button>
          </span>
        </div>
        <div className="baris-atur">
          <span className="atur-label">Ukuran teks</span>
          <span
            className="segmen segmen--kecil"
            role="group"
            aria-label="Ukuran teks"
          >
            {(
              [
                ["kecil", "Kecil"],
                ["standar", "Standar"],
                ["besar", "Besar"],
              ] as const
            ).map(([nilai, label]) => (
              <button
                key={nilai}
                type="button"
                aria-pressed={tampilan.ukuranTeks === nilai}
                onClick={() => ubah({ ukuranTeks: nilai })}
              >
                {label}
              </button>
            ))}
          </span>
        </div>
        <p className={ui.caption}>Preferensi tersimpan pada perangkat ini.</p>
      </section>
    </>
  );
}

/** Tautan perkenalan ulang + keterangan aplikasi. */
function BagianLainnya() {
  return (
    <>
      <h2 className="judul-bagian">Lainnya</h2>
      <section className="akun-pengaturan-v2">
        <Link href="/?panduan=ulang" className="tautan-baris">
          <span className={ui.rowLabel}><Ikon nama="catatan" ukuran={19} /> Panduan penggunaan</span>
          <span className="baris-kanan">
            <Ikon nama="chevron-kanan" ukuran={16} />
          </span>
        </Link>
        <Link href="/sambutan" className="tautan-baris">
          <span className={ui.rowLabel}><Ikon nama="lapisan" ukuran={19} /> Lihat perkenalan aplikasi</span>
          <span className="baris-kanan">
            <Ikon nama="chevron-kanan" ukuran={16} />
          </span>
        </Link>
        <p className="catatan-kaki" style={{ marginTop: 8 }}>
          Aplikasi Santri — pemantauan hifzh, diniyyah, kehadiran, olahraga, dan
          catatan musyrif. Ponpes Minhajus Sunnah Magelang · Marhalah Wustha.
        </p>
      </section>
    </>
  );
}

function IsiAkun() {
  const modeContoh = !supabaseTerhubung();
  const router = useRouter();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [memuat, setMemuat] = useState(!modeContoh);
  const [galatProfil, setGalatProfil] = useState(false);
  const [ulangProfil, setUlangProfil] = useState(0);
  const [prosesKeluar, setProsesKeluar] = useState(false);

  // Ubah kata sandi
  const [sandiBaru, setSandiBaru] = useState("");
  const [konfirmasiBaru, setKonfirmasiBaru] = useState("");
  const [pesanSandi, setPesanSandi] = useState<string | null>(null);
  const [sandiSukses, setSandiSukses] = useState(false);
  const [prosesSandi, setProsesSandi] = useState(false);

  useEffect(() => {
    if (modeContoh) return;
    let aktif = true;
    setMemuat(true);
    setGalatProfil(false);
    (async () => {
      const hasil = await periksaProfilLogin();
      if (!aktif) return;
      setProfil(hasil.profil);
      setGalatProfil(hasil.status === "gagal");
      setMemuat(false);
    })();
    return () => {
      aktif = false;
    };
  }, [modeContoh, ulangProfil]);

  async function tanganiKeluar() {
    setProsesKeluar(true);
    await keluarDariSesi();
    router.replace("/login");
    router.refresh();
  }

  async function tanganiUbahSandi(acara: FormEvent<HTMLFormElement>) {
    acara.preventDefault();
    setPesanSandi(null);
    setSandiSukses(false);
    if (sandiBaru.length < 10) {
      setPesanSandi("Kata sandi baru minimal 10 karakter.");
      return;
    }
    if (sandiBaru !== konfirmasiBaru) {
      setPesanSandi("Konfirmasi kata sandi tidak sama. Periksa kembali.");
      return;
    }
    setProsesSandi(true);
    try {
      const supabase = buatKlienBrowser();
      const { error } = await supabase.auth.updateUser({
        password: sandiBaru,
      });
      if (error) {
        setPesanSandi(
          /different from the old|same as/i.test(error.message)
            ? "Kata sandi baru harus berbeda dari kata sandi lama."
            : "Gagal menyimpan kata sandi baru. Coba lagi beberapa saat lagi.",
        );
        return;
      }
      setSandiBaru("");
      setKonfirmasiBaru("");
      setSandiSukses(true);
      setPesanSandi(
        "Kata sandi berhasil diubah. Gunakan kata sandi baru untuk masuk berikutnya.",
      );
    } catch {
      setPesanSandi("Gagal menghubungi layanan. Coba lagi beberapa saat lagi.");
    } finally {
      setProsesSandi(false);
    }
  }

  if (modeContoh) {
    return (
      <div className={`akun-editorial ${ui.root} ${ui.account}`}>
        <PenandaTahap />
        <header className="master-modul-hero"><div><h1 className="judul-halaman">Akun</h1>
        <p className="subjudul">Profil pengguna yang masuk.</p></div></header>
        <section className="kartu kartu-akun">
          <AvatarInisial nama="Pengguna Contoh" ukuran="besar" />
          <h2>Mode contoh</h2>
          <p>
            Aplikasi sedang berjalan tanpa login asli (env Supabase belum
            terisi), jadi belum ada profil yang bisa ditampilkan. Pada pemakaian
            asli, halaman ini berisi nama, peran, dan surel akun yang masuk
            beserta tombol keluar.
          </p>
          <Link href="/login" className="tombol">
            Ke halaman masuk
          </Link>
        </section>
        <BagianPengaturan />
      </div>
    );
  }

  return (
    <div className={`akun-editorial ${ui.root} ${ui.account}`}>
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Akun</h1><p className="subjudul">Kelola profil dan pengaturan aplikasi.</p></div></header>

      {memuat && <RangkaKartu />}

      {!memuat && galatProfil && <KartuGalat pesan={PESAN_GALAT_SESI} onCobaLagi={() => setUlangProfil(n => n + 1)} />}
      {!memuat && !profil && !galatProfil && (
        <p className="pesan-galat" role="alert">
          Profil pengguna belum ditemukan di tabel profiles. Hubungi admin agar
          akun Anda didaftarkan profil dan perannya.
        </p>
      )}

      {!memuat && profil && (
        <>
          {/* Kartu profil prototipe: baris avatar 48px + nama tebal
              + peran redup (+ surel kecil). */}
          <section className="akun-profil-v2">
            <AvatarProfil id={profil.id} nama={profil.nama} ukuran="besar" />
            <div className={ui.profileIdentity}>
              <h2>{profil.nama}</h2>
              <span className={ui.role}>{LABEL_PERAN[profil.peran]}</span>
              {profil.email && <p className={ui.caption}>{profil.email}</p>}
            </div>
          </section>

          {profil.semuaPeran.length > 1 && (
            <>
              <h2 className="judul-bagian">Peran aktif</h2>
              <section className="akun-pengaturan-v2">
                <div className="baris-atur">
                  <span className="atur-label">Bertindak sebagai</span>
                  <select
                    aria-label="Peran aktif"
                    value={profil.peran}
                    onChange={(e) => {
                      const peranBaru = e.target.value as Peran;
                      if (peranBaru === profil.peran) return;
                      aturPeranAktif(peranBaru);
                      window.location.reload();
                    }}
                    style={{
                      maxWidth: 190,
                      minHeight: 36,
                      padding: "4px 8px",
                      borderRadius: 10,
                      border: "1px solid var(--masukan)",
                      background: "var(--permukaan)",
                      color: "var(--teks)",
                      fontSize: 13,
                    }}
                  >
                    {profil.semuaPeran.map((peran) => (
                      <option key={peran} value={peran}>
                        {LABEL_PERAN[peran]}
                        {peran === profil.peranUtama ? " (utama)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <p className={ui.caption}>
                  Menu dan data mengikuti peran aktif. Pilihan tersimpan di
                  perangkat ini.
                </p>
              </section>
            </>
          )}
          <BagianPengaturan />
          <h2 className="judul-bagian">Pengaturan akun</h2>
          <details className="akun-detail-v3"><summary><span className={ui.rowLabel}><Ikon nama="gambar" ukuran={19} /> Ubah foto profil</span><Ikon nama="chevron-kanan" ukuran={16} /></summary><FotoProfil id={profil.id} nama={profil.nama} /></details>

          <details className="akun-detail-v3">
            <summary><span className={ui.rowLabel}><Ikon nama="perisai" ukuran={19} /> Hak akses Anda</span><Ikon nama="chevron-kanan" ukuran={16} /></summary>
            <p>{RINGKASAN_PERAN[profil.peran]}</p>
            <p className="catatan-kaki">
              Menu dan tombol yang tampil di aplikasi mengikuti hak akses ini;
              data yang bukan hak Anda tidak ditampilkan dan ditolak langsung
              oleh database.
            </p>
          </details>

          <details className="akun-detail-v3">
            <summary><span className={ui.rowLabel}><Ikon nama="gembok" ukuran={19} /> Ubah kata sandi</span><Ikon nama="chevron-kanan" ukuran={16} /></summary>
            <p>
              Gunakan minimal 10 karakter. Kata sandi baru berlaku untuk masuk berikutnya di semua perangkat.
            </p>
            <form className="formulir" onSubmit={tanganiUbahSandi}>
              <KolomSandi
                label="Kata sandi baru"
                nama="kata-sandi-baru"
                autoComplete="new-password"
                nilai={sandiBaru}
                onUbah={setSandiBaru}
              />
              <KolomSandi
                label="Konfirmasi kata sandi baru"
                nama="konfirmasi-kata-sandi-baru"
                autoComplete="new-password"
                nilai={konfirmasiBaru}
                onUbah={setKonfirmasiBaru}
              />
              {pesanSandi && (
                <p
                  className={sandiSukses ? "pesan-sukses" : "pesan-galat"}
                  role={sandiSukses ? "status" : "alert"}
                >
                  {pesanSandi}
                </p>
              )}
              <button type="submit" className="tombol" disabled={prosesSandi || !sandiBaru || !konfirmasiBaru}>
                {prosesSandi && <Putaran />}{" "}
                {prosesSandi ? "Menyimpan…" : "Simpan kata sandi baru"}
              </button>
            </form>
          </details>

          {profil.peran === "admin" && (
            <>
              <h2 className="judul-bagian">Administrasi</h2>
              <section className="akun-pengaturan-v2">
                <Link href="/admin" className="tautan-baris">
                  <span className={ui.rowLabel}><Ikon nama="perisai" ukuran={19} /> Panel Admin</span>
                  <Ikon nama="chevron-kanan" ukuran={16} />
                </Link>
              </section>
            </>
          )}
          <BagianLainnya />

          <button
            type="button"
            className="tombol tombol-penuh tombol-keluar"
            onClick={tanganiKeluar}
            disabled={prosesKeluar}
          >
            {prosesKeluar ? <Putaran /> : <Ikon nama="keluar" ukuran={18} />}{" "}
            {prosesKeluar ? "Memproses…" : "Keluar"}
          </button>
        </>
      )}
    </div>
  );
}
