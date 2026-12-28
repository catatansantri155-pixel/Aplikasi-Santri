"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  jendelaAplikasi,
  petunjukPemasangan,
  type PermintaanPasang,
} from "@/lib/pwa";
import { usePathname } from "next/navigation";
import { LayarMuatAkses, Putaran } from "@/components/Muat";
import { Ikon } from "@/components/Ikon";
import SlideAkses from "@/components/SlideAkses";

/** Gerbang penggunaan jendela PWA. Tidak menyimpan flag 'sudah pasang' yang menipu. */
export default function AksesPwa({ children }: { children: ReactNode }) {
  const aktif = process.env.NODE_ENV === "production";
  const pathname = usePathname();
  const [status, setStatus] = useState<"periksa" | "browser" | "aplikasi">(
    aktif ? "periksa" : "aplikasi",
  );
  const [petunjuk, setPetunjuk] = useState<ReturnType<
    typeof petunjukPemasangan
  > | null>(null);
  const [versiBaru, setVersiBaru] = useState(false);
  const [siap, setSiap] = useState(false),
    [sibuk, setSibuk] = useState(false),
    [pesan, setPesan] = useState("");
  const permintaan = useRef<PermintaanPasang | null>(null);
  const petunjukDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!aktif) return;
    const mode = window.matchMedia("(display-mode: standalone)"),
      overlay = window.matchMedia("(display-mode: window-controls-overlay)");
    const periksa = () =>
      setStatus(
        jendelaAplikasi(
          mode.matches,
          overlay.matches,
          (navigator as Navigator & { standalone?: boolean }).standalone,
        )
          ? "aplikasi"
          : "browser",
      );
    const tawaran = (e: Event) => {
      e.preventDefault();
      permintaan.current = e as PermintaanPasang;
      setSiap(true);
    };
    const terpasang = () => {
      permintaan.current = null;
      setSiap(false);
      setPesan(
        "Pemasangan selesai. Buka Monitoring Santri dari ikon aplikasi untuk melanjutkan.",
      );
      periksa();
    };
    periksa();
    setPetunjuk(
      petunjukPemasangan(navigator.userAgent, navigator.maxTouchPoints),
    );
    window.addEventListener("beforeinstallprompt", tawaran);
    window.addEventListener("appinstalled", terpasang);
    window.addEventListener("focus", periksa);
    mode.addEventListener("change", periksa);
    overlay.addEventListener("change", periksa);
    const sw = "serviceWorker" in navigator && window.isSecureContext ? navigator.serviceWorker : null;
    let terkendali = Boolean(sw?.controller);
    const pengendaliBerubah = () => {
      if (terkendali && sw?.controller) setVersiBaru(true);
      terkendali = Boolean(sw?.controller);
    };
    sw?.addEventListener("controllerchange", pengendaliBerubah);
    if (sw) {
      sw
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          setPesan(
            "Persiapan aplikasi belum berhasil. Periksa koneksi, lalu muat ulang halaman ini.",
          );
        });
    }
    return () => {
      sw?.removeEventListener("controllerchange", pengendaliBerubah);
      window.removeEventListener("beforeinstallprompt", tawaran);
      window.removeEventListener("appinstalled", terpasang);
      window.removeEventListener("focus", periksa);
      mode.removeEventListener("change", periksa);
      overlay.removeEventListener("change", periksa);
    };
  }, [aktif]);
  async function pasang() {
    const e = permintaan.current;
    if (!e || sibuk) return;
    permintaan.current = null;
    setSiap(false);
    setSibuk(true);
    setPesan("");
    try {
      await e.prompt();
      const hasil = await e.userChoice;
      setPesan(
        hasil.outcome === "accepted"
          ? "Selesaikan pemasangan, lalu buka Monitoring Santri dari ikon aplikasi."
          : "Pemasangan belum selesai. Anda dapat memasangnya melalui menu browser pada Cara memasang.",
      );
    } catch {
      setPesan("Gunakan menu browser pada Cara memasang.");
    } finally {
      setSibuk(false);
    }
  }
  // Tautan pemulihan sandi harus dapat diselesaikan pada browser pembuka surel.
  if (
    status === "aplikasi" ||
    ["/lupa-sandi", "/atur-sandi", "/konfirmasi-email"].includes(pathname)
  )
    return <>
      {versiBaru && !["/login", "/daftar", "/sambutan", "/lupa-sandi", "/atur-sandi", "/konfirmasi-email"].includes(pathname) && (
        <div role="status" className="pwa-pesan" style={{ position: "fixed", zIndex: 100, insetInline: 12, top: 8, maxWidth: 440, margin: "0 auto", padding: 12, background: "var(--permukaan)", border: "1px solid var(--masukan)", borderRadius: 14, boxShadow: "0 4px 18px #0002" }}>
          <p style={{ margin: "0 0 8px" }}>Versi aplikasi baru tersedia. Simpan isian terlebih dahulu sebelum memperbarui.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="tombol tombol-sekunder" type="button" onClick={() => setVersiBaru(false)}>Nanti</button>
            <button className="tombol" type="button" onClick={() => window.location.reload()}>Muat ulang</button>
          </div>
        </div>
      )}
      {children}
    </>;
  if (status === "periksa") return <LayarMuatAkses />;
  return (
    <div className="akses-shell akses-kaca pwa-gerbang pwa-akses-awal pwa-kaca" data-varian="pasang">
      <div className="akses-grid">
        <SlideAkses />
        <main className="akses-form-panel" aria-labelledby="pwa-judul">
          <div className="auth-kolom pwa-isi">
            <h1 className="auth-judul" id="pwa-judul">Pasang aplikasi</h1>
            <p className="auth-sub">Monitoring Santri membantu Anda memantau hafalan, pembelajaran, dan keseharian santri.</p>
            <div className="pwa-perangkat">
              <Ikon nama="centang" ukuran={16} />
              <span>{petunjuk?.platform ?? "Perangkat Anda"} · Pasang dari browser</span>
            </div>
            <button
              type="button"
              className="tombol pwa-pasang"
              onClick={() =>
                siap ? void pasang() : petunjukDialog.current?.showModal()
              }
              disabled={sibuk}
            >
              {sibuk && <Putaran />}
              {sibuk ? "Membuka pemasangan…" : "Pasang sekarang"}
            </button>
            <button
              type="button"
              className="pwa-muat-ulang"
              onClick={() => petunjukDialog.current?.showModal()}
            >
              Cara memasang <Ikon nama="chevron-kanan" ukuran={16} />
            </button>
            {pesan && <p className="pwa-pesan" role="status">{pesan}</p>}
            <p className="pwa-catatan">Sudah terpasang? Buka dari ikon aplikasi di layar utama atau menu aplikasi komputer.</p>
          </div>
          <dialog
            ref={petunjukDialog}
            className="pwa-dialog"
            aria-labelledby="judul-pasang-manual"
          >
            <div className="pwa-dialog-kepala">
              <div>
                <span className="pwa-label">{petunjuk?.platform}</span>
                <h2 id="judul-pasang-manual">Cara memasang</h2>
              </div>
              <button type="button" className="pwa-dialog-tutup" aria-label="Tutup petunjuk" onClick={() => petunjukDialog.current?.close()}>
                <Ikon nama="tutup" ukuran={20} />
              </button>
            </div>
            <ol className="pwa-langkah">
              {petunjuk?.langkah.map((l, i) => (
                <li key={l}>
                  <span>{i + 1}</span>
                  <p>{l}</p>
                </li>
              ))}
            </ol>
            <p className="pwa-bantuan">
              Dari WhatsApp atau Telegram, pilih Buka di browser terlebih dahulu.
              Tidak perlu mengunduh berkas APK.
            </p>
            <div className="pwa-dialog-aksi">
              <button type="button" className="tombol tombol-sekunder" onClick={() => window.location.reload()}>
                <Ikon nama="muat-ulang" ukuran={16} /> Muat ulang
              </button>
              <button type="button" className="tombol" onClick={() => petunjukDialog.current?.close()}>
                Kembali
              </button>
            </div>
          </dialog>
        </main>
      </div>
    </div>
  );
}
