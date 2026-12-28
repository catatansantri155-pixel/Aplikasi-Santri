"use client";
import { fetchTerbatas } from "@/lib/jaringan";
import { PenandaMuat, Putaran } from "@/components/Muat";

/**
 * Halaman Atur Kata Sandi Baru — tujuan akhir alur lupa sandi
 * (keputusan user 4 Nov 2026). Tanpa kerangka aplikasi.
 *
 * Pengguna tiba di sini lewat tautan surel → /auth/callback menukar
 * kode menjadi SESI PEMULIHAN lalu mengalihkan ke halaman ini. Bila
 * sesi itu tidak ada (tautan dibuka langsung, tidak valid, atau
 * kedaluwarsa), yang tampil pesan penjelasan + tautan meminta
 * tautan baru di /lupa-sandi — formulir tidak ditampilkan.
 *
 * Sandi baru disimpan melalui API yang memeriksa sesi pemulihan terikat
 * akun dan sesi. Setelah berhasil, pengguna diminta masuk kembali.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import PenandaTahap from "@/components/PenandaTahap";
import KolomSandi from "@/components/KolomSandi";
import RangkaAuth from "@/components/RangkaAuth";
import { supabaseTerhubung } from "@/lib/data/santri";

type Keadaan = "memeriksa" | "tanpa-sesi" | "galat-periksa" | "formulir" | "sukses";

export default function HalamanAturSandi() {
  const modeSupabase = supabaseTerhubung();
  const [keadaan, setKeadaan] = useState<Keadaan>(
    modeSupabase ? "memeriksa" : "tanpa-sesi",
  );
  const [kataSandi, setKataSandi] = useState("");
  const [konfirmasi, setKonfirmasi] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const kunciKirim = useRef(false);

  useEffect(() => {
    if (!modeSupabase) return;
    let aktif = true;
    (async () => {
      try {
        const respons = await fetchTerbatas("/api/auth/pemulihan", { cache: "no-store" });
        if (!aktif) return;
        setKeadaan(respons.ok ? "formulir" : respons.status === 401 ? "tanpa-sesi" : "galat-periksa");
      } catch {
        if (aktif) setKeadaan("galat-periksa");
      }
    })();
    return () => {
      aktif = false;
    };
  }, [modeSupabase]);

  async function tanganiKirim(acara: FormEvent<HTMLFormElement>) {
    acara.preventDefault();
    if (kunciKirim.current) return;
    setGalat(null);
    if (kataSandi.length < 10) {
      setGalat("Kata sandi baru minimal 10 karakter.");
      return;
    }
    if (kataSandi !== konfirmasi) {
      setGalat("Konfirmasi kata sandi tidak sama. Periksa kembali.");
      return;
    }
    kunciKirim.current = true;
    setMengirim(true);
    try {
      const respons = await fetchTerbatas("/api/auth/pemulihan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: kataSandi }),
      });
      if (respons.status === 401) {
        setKataSandi("");
        setKonfirmasi("");
        setKeadaan("tanpa-sesi");
        return;
      }
      const hasil = await respons.json();
      if (!respons.ok || hasil.berhasil !== true) {
        setGalat(typeof hasil.error === "string" ? hasil.error : "Gagal menyimpan kata sandi baru. Coba lagi.");
        return;
      }
      setKataSandi("");
      setKonfirmasi("");
      setKeadaan("sukses");
    } catch {
      setGalat("Gagal menghubungi layanan. Coba lagi beberapa saat lagi.");
    } finally {
      kunciKirim.current = false;
      setMengirim(false);
    }
  }

  return (
    <RangkaAuth varian="pemulihan">
      <div className="auth-kolom">
        <h1 className="auth-judul">Atur Kata Sandi Baru</h1>
        <p className="auth-sub">Tetapkan kata sandi baru untuk akun Anda.</p>

        {!modeSupabase && (
          <PenandaTahap teks="Mode contoh · Layanan pemulihan belum diaktifkan." />
        )}

        {keadaan === "memeriksa" && (
          <PenandaMuat teks="Memeriksa tautan Anda…" />
        )}

        {keadaan === "galat-periksa" && (
          <>
            <p className="pesan-galat" role="alert">Belum dapat memeriksa sesi pemulihan. Periksa koneksi lalu coba lagi.</p>
            <button type="button" className="tombol tombol-penuh" onClick={() => window.location.reload()}>Coba lagi</button>
          </>
        )}

        {keadaan === "tanpa-sesi" && (
          <>
            <p className="pesan-galat" role="alert">
              Tautan atur ulang tidak valid atau sudah kedaluwarsa. Minta tautan
              baru, lalu buka tautan terbaru dari surel Anda.
            </p>
            <p style={{ marginTop: 12 }}>
              <Link
                href="/lupa-sandi"
                className="tombol tombol-besar tombol-penuh"
              >
                Minta tautan baru
              </Link>
            </p>
          </>
        )}

        {keadaan === "formulir" && (
          <form className="formulir" onSubmit={tanganiKirim}>
            <KolomSandi
              label="Kata sandi baru"
              nama="kata-sandi-baru"
              autoComplete="new-password"
              nilai={kataSandi}
              onUbah={setKataSandi}
            />
            <KolomSandi
              label="Konfirmasi kata sandi baru"
              nama="konfirmasi-kata-sandi-baru"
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
              {mengirim ? "Memproses…" : "Simpan kata sandi baru"}
            </button>
          </form>
        )}

        {keadaan === "sukses" && (
          <>
            <p className="pesan-sukses" role="status">
              Kata sandi baru tersimpan. Gunakan kata sandi baru saat masuk.
              Jika Anda membuka tautan dari browser email, kembali ke aplikasi yang terpasang.
            </p>
            <p style={{ marginTop: 12 }}>
              <Link href="/login" className="tombol tombol-besar tombol-penuh">
                Kembali ke halaman masuk
              </Link>
            </p>
          </>
        )}
      </div>
    </RangkaAuth>
  );
}
