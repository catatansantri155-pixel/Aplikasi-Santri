import type { ReactNode } from "react";
import VisualAkses from "@/components/VisualAkses";
import SlideAkses from "@/components/SlideAkses";

const LANGKAH_BAWAAN = [
  "Masuk menggunakan email akun Anda",
  "Buka modul sesuai tugas dan akses",
  "Catat dan pantau perkembangan santri",
];
export default function RangkaAuth({
  children,
  langkah = LANGKAH_BAWAAN,
  varian = "masuk",
}: {
  children: ReactNode;
  langkah?: string[];
  varian?: "masuk" | "daftar" | "pemulihan";
}) {
  if (varian === "masuk" || varian === "daftar") {
    return (
      <div className="akses-shell akses-kaca" data-varian={varian}>
        <div className="akses-grid">
          <SlideAkses />
          <main className="akses-form-panel">
            {children}
          </main>
        </div>
      </div>
    );
  }
  return (
    <div className="akses-shell" data-varian={varian}>
      <div className="akses-grid">
        <aside className="akses-panggung">
          <VisualAkses />
          <div className="akses-panggung-teks">
            <span className="akses-kicker">
              ILMU TERCATAT, PERKEMBANGAN TERPANTAU
            </span>
            <h2>
              Kembali terhubung dengan akun Anda.
            </h2>
            <p>
              Hafalan, nilai, kehadiran, dan keseharian dalam satu aplikasi.
            </p>
            <ol className="akses-langkah">
              {langkah.map((teks, i) => (
                <li key={teks}>
                  <span>{i + 1}</span>
                  {teks}
                </li>
              ))}
            </ol>
          </div>
        </aside>
        <main className="akses-form-panel">
          <span className="akses-kartu-kicker">
            PEMULIHAN AKUN
          </span>
          {children}
        </main>
      </div>
      <footer className="akses-footer">
        Monitoring Santri · Minhajus Sunnah Magelang
      </footer>
    </div>
  );
}
