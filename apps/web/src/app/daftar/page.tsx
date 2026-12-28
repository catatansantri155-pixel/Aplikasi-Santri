"use client";
import { Putaran } from "@/components/Muat";

/**
 * Halaman Daftar — SIGN UP KHUSUS WALI (keputusan user 4 Nov 2026).
 * Staf (pengajar hifzh/diniyyah, musyrif) TIDAK mendaftar di sini:
 * akun mereka dibuatkan admin (Panel Admin → tab Akun). Halaman ini
 * tanpa kerangka aplikasi (lihat Kerangka).
 *
 * Alur: supabase.auth.signUp dengan emailRedirectTo ke
 * /auth/callback?next=/login. Dua hasil ditangani:
 * (a) Sesi langsung ada (konfirmasi surel nonaktif): baris profiles
 *     (peran 'wali') disisipkan saat itu juga — diizinkan RLS oleh
 *     migrasi 0006 — lalu pesan sukses tampil di halaman ini.
 * (b) Tanpa sesi (konfirmasi surel aktif): nama dan nomor WhatsApp
 *     (untuk notifikasi WhatsApp laporan anak) disimpan sebagai
 *     penanda tertunda localStorage `santri.daftarWali`; profil
 *     dilengkapi otomatis oleh halaman login setelah masuk pertama
 *     (lib/sesi.ts: cobaLengkapiProfilWaliTertunda).
 * Akun wali yang belum ditautkan admin ke santri TIDAK melihat data
 * apa pun (RLS: wali hanya membaca santri tertaut di wali_santri).
 */
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import PenandaTahap from "@/components/PenandaTahap";
import KolomSandi from "@/components/KolomSandi";
import RangkaAuth from "@/components/RangkaAuth";
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung } from "@/lib/data/santri";
import { normalisasiNomorWhatsapp } from "@/lib/data/whatsapp";
import { KUNCI_DAFTAR_WALI_TERTUNDA } from "@/lib/sesi";

type Keadaan =
  | { jenis: "formulir" }
  | { jenis: "sukses-sesi" }
  | { jenis: "menunggu-konfirmasi" };

function pesanGalatDaftar(pesanMentah: string): string {
  if (/already registered|already exists/i.test(pesanMentah)) {
    return "Surel ini sudah terdaftar. Silakan masuk lewat halaman login, atau gunakan lupa kata sandi bila lupa sandinya.";
  }
  if (/password.*(short|least|weak)/i.test(pesanMentah)) {
    return "Kata sandi terlalu pendek atau terlalu lemah. Gunakan minimal 10 karakter dengan campuran huruf dan angka.";
  }
  if (/invalid.*email|email.*invalid/i.test(pesanMentah)) {
    return "Alamat surel tidak valid. Periksa kembali penulisannya.";
  }
  if (/rate limit|too many/i.test(pesanMentah)) {
    return "Terlalu banyak percobaan. Tunggu beberapa saat, lalu coba lagi.";
  }
  return "Pendaftaran gagal. Periksa koneksi internet, lalu coba lagi.";
}

export default function HalamanDaftar() {
  const modeSupabase = supabaseTerhubung();
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [nomorWhatsapp, setNomorWhatsapp] = useState("");
  const [kataSandi, setKataSandi] = useState("");
  const [konfirmasi, setKonfirmasi] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const kunciKirim = useRef(false);
  const [keadaan, setKeadaan] = useState<Keadaan>({ jenis: "formulir" });

  async function tanganiKirim(acara: FormEvent<HTMLFormElement>) {
    acara.preventDefault();
    if (kunciKirim.current) return;
    setGalat(null);
    if (!modeSupabase) {
      setGalat(
        "Pendaftaran asli belum aktif: env Supabase belum terisi, aplikasi sedang berjalan dalam mode contoh.",
      );
      return;
    }
    if (nama.trim().length === 0) {
      setGalat("Nama wali wajib diisi.");
      return;
    }
    const nomorWhatsappTernormalisasi =
      normalisasiNomorWhatsapp(nomorWhatsapp);
    if (!nomorWhatsappTernormalisasi) {
      setGalat(
        "Nomor WhatsApp tidak valid. Isi nomor WhatsApp aktif diawali 08, misalnya 08xxxxxxxxxx, agar notifikasi laporan anak dapat dikirim ke nomor tersebut.",
      );
      return;
    }
    if (kataSandi.length < 10) {
      setGalat("Kata sandi minimal 10 karakter.");
      return;
    }
    if (kataSandi !== konfirmasi) {
      setGalat("Konfirmasi kata sandi tidak sama. Periksa kembali.");
      return;
    }
    kunciKirim.current = true;
    setMengirim(true);
    try {
      const supabase = buatKlienBrowser();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: kataSandi,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/login`,
          data: {
            nama: nama.trim(),
            nomor_whatsapp: nomorWhatsappTernormalisasi,
          },
        },
      });
      if (error) {
        setGalat(pesanGalatDaftar(error.message));
        return;
      }
      if (data.session && data.user) {
        // Jalur (a): sesi langsung aktif → buat profil wali sekarang.
        const { data: profilSiap, error: galatProfil } = await supabase.rpc(
          "pastikan_profil_wali",
        );
        if (galatProfil || profilSiap !== true) {
          setGalat(
            "Akun terdaftar, tetapi profil wali belum dapat dibuat. Silakan masuk lewat halaman login; bila akses belum tampil, hubungi admin.",
          );
          return;
        }
        setKeadaan({ jenis: "sukses-sesi" });
        return;
      }
      // Jalur (b): menunggu konfirmasi surel → simpan nama dan nomor
      // WhatsApp tertunda.
      try {
        localStorage.setItem(
          KUNCI_DAFTAR_WALI_TERTUNDA,
          JSON.stringify({
            nama: nama.trim(),
            email: email.trim(),
            nomor_whatsapp: nomorWhatsappTernormalisasi,
          }),
        );
      } catch {
        // Storage tidak tersedia: profil dilengkapi admin secara
        // manual; pesan di layar tetap menjelaskan langkahnya.
      }
      setKeadaan({ jenis: "menunggu-konfirmasi" });
    } catch {
      setGalat(
        "Gagal menghubungi layanan pendaftaran. Coba lagi beberapa saat lagi.",
      );
    } finally {
      kunciKirim.current = false;
      setMengirim(false);
    }
  }

  return (
    <RangkaAuth
      varian="daftar"
      langkah={[
        "Isi data wali, nomor WhatsApp, dan buat kata sandi",
        "Masuk dengan akun yang baru dibuat",
        "Admin menautkan akun Anda ke santri, lalu notifikasi WhatsApp laporan anak dikirim ke nomor Anda",
      ]}
    >
      <div className="auth-kolom">
        <h1 className="auth-judul">Buat akun wali</h1>
        <p className="auth-sub">
          Daftar untuk mengikuti perkembangan anak Anda dan menerima
          notifikasi WhatsApp laporan anak. Akun pengajar dan musyrif
          disiapkan oleh admin.
        </p>

        {!modeSupabase && (
          <PenandaTahap teks="Mode contoh · Layanan pendaftaran belum diaktifkan." />
        )}

        {keadaan.jenis === "sukses-sesi" && (
          <>
            <p className="pesan-sukses" role="status">
              Pendaftaran berhasil. Akun Anda sudah aktif sebagai wali.
            </p>
            <p style={{ marginTop: 12 }}>
              Data anak Anda akan tampil setelah admin menautkan akun ini ke
              santri, dan notifikasi WhatsApp laporan anak akan dikirim ke
              nomor WhatsApp yang Anda daftarkan. Hubungi admin pondok untuk
              proses penautan.
            </p>
            <Link href="/" className="tombol tombol-besar tombol-penuh">
              Masuk ke beranda
            </Link>
          </>
        )}

        {keadaan.jenis === "menunggu-konfirmasi" && (
          <>
            <p className="pesan-sukses" role="status">
              Pendaftaran diterima. Periksa kotak masuk surel Anda untuk
              mengonfirmasi akun.
            </p>
            <p style={{ marginTop: 12 }}>
              Setelah mengonfirmasi dan masuk pertama kali, profil wali Anda
              dilengkapi otomatis. Data anak tampil setelah admin menautkan
              akun Anda ke santri, dan notifikasi WhatsApp laporan anak akan
              dikirim ke nomor WhatsApp yang Anda daftarkan.
            </p>
            <Link href="/login" className="tombol tombol-besar tombol-penuh">
              Ke halaman masuk
            </Link>
          </>
        )}

        {keadaan.jenis === "formulir" && (
          <>
            <p className="akses-catatan">
              Ikuti konfirmasi email bila diminta. Data anak akan tampil
              setelah admin menautkan akun ini ke santri. Nomor WhatsApp
              dipakai untuk notifikasi WhatsApp laporan anak.
            </p>
            <form className="formulir" onSubmit={tanganiKirim}>
              <label>
                Nama wali
                <input
                  type="text"
                  name="nama"
                  autoComplete="name"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama lengkap orang tua / wali"
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Nomor WhatsApp
                <input
                  type="tel"
                  name="nomor-whatsapp"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="08xxxxxxxxxx"
                  required
                  value={nomorWhatsapp}
                  onChange={(e) => setNomorWhatsapp(e.target.value)}
                />
              </label>
              <KolomSandi
                label="Kata sandi"
                nama="kata-sandi"
                autoComplete="new-password"
                nilai={kataSandi}
                onUbah={setKataSandi}
              />
              <KolomSandi
                label="Konfirmasi kata sandi"
                nama="konfirmasi-kata-sandi"
                autoComplete="new-password"
                nilai={konfirmasi}
                onUbah={setKonfirmasi}
              />
              {galat && (
                <p className="pesan-galat" role="alert">
                  {galat}
                </p>
              )}
              <button
                type="submit"
                className="tombol tombol-besar tombol-penuh"
                disabled={mengirim}
              >
                {mengirim && <Putaran />}{" "}
                {mengirim ? "Memproses…" : "Buat akun wali"}
              </button>
            </form>
            <p className="catatan-kaki" style={{ textAlign: "center" }}>
              Sudah punya akun? <Link href="/login">Masuk di sini</Link>
            </p>
          </>
        )}
      </div>
    </RangkaAuth>
  );
}
