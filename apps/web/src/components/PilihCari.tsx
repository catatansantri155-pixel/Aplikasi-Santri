"use client";
/**
 * PilihCari — pemilih (combobox) yang bisa diketik untuk mencari,
 * dipakai semua pemilih daftar panjang/dinamis (santri, wali,
 * kelas/rombel, semester, sasaran, dsb.) atas perintah user
 * 20 Des 2026: "pilih santri di semua halaman, pilih ortu, pilih
 * dll dibuat ada searchnya".
 *
 * Perilaku: membuka pemilih langsung mengosongkan kolom (siap
 * ketik, tidak perlu menghapus nama terpilih dulu; label terpilih
 * tampil sebagai placeholder dan pilihan lama tetap berlaku bila
 * ditutup tanpa memilih). Ketik untuk menyaring (nama/NIS/kata
 * kunci opsi), klik/sentuh atau Enter memilih, panah atas/bawah
 * berpindah, Esc menutup dan mengembalikan label terpilih.
 * Daftar dipilih lewat klik (bukan pointerdown) agar sentuhan
 * untuk menggulir daftar di HP tidak ikut memilih opsi. Nilai yang
 * dikirim ke pemanggil sama persis dengan <select> sebelumnya,
 * jadi validasi form tidak berubah. Daftar meniru lembar dropdown
 * asli HP (contoh user 20 Des 2026): panel gelap membulat besar,
 * opsi putih besar bergaris pemisah, radio kanan hijau untuk
 * terpilih; dropdown pendek tetap <select> asli. Bila `name` diberikan, nilai
 * ikut terkirim lewat input tersembunyi (form tanpa state).
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import styles from "./pilih-cari.module.css";

export interface OpsiPilihCari {
  nilai: string;
  label: string;
  /** Kata kunci tambahan untuk pencarian (mis. NIS, nama wali). */
  cari?: string;
}

interface Props {
  nilai?: string;
  nilaiAwal?: string;
  onUbah?: (nilai: string) => void;
  opsi: OpsiPilihCari[];
  placeholder?: string;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  name?: string;
  className?: string;
  style?: CSSProperties;
}

function normalisasi(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

export default function PilihCari({
  nilai: nilaiLuar,
  nilaiAwal = "",
  onUbah,
  opsi,
  placeholder = "Pilih…",
  ariaLabel,
  required,
  disabled,
  name,
  className,
  style,
}: Props) {
  const idDasar = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [terbuka, setTerbuka] = useState(false);
  // Arah membuka meniru <select> asli (pola sebelum PilihCari):
  // daftar membuka ke atas bila ruang di bawah sempit (mis. dekat
  // navigasi bawah), ke bawah bila ruang cukup.
  const [keAtas, setKeAtas] = useState(false);
  const [tinggiMaks, setTinggiMaks] = useState(360);
  const [ketik, setKetik] = useState<string | null>(null);
  const [sorot, setSorot] = useState(0);
  const [nilaiDalam, setNilaiDalam] = useState(nilaiAwal);
  const nilai = nilaiLuar ?? nilaiDalam;
  const wadahRef = useRef<HTMLDivElement>(null);
  const daftarRef = useRef<HTMLUListElement>(null);
  // scrollIntoView hanya untuk navigasi papan ketik; saat jari
  // menggulir daftar, sorot yang berpindah tidak boleh melawan
  // guliran pengguna.
  const sorotDariKeyboardRef = useRef(false);

  const terpilih = opsi.find((o) => o.nilai === nilai) ?? null;
  const teksTampil = ketik ?? terpilih?.label ?? "";

  const tersaring = useMemo(() => {
    const q = normalisasi((ketik ?? "").trim());
    if (!q) return opsi;
    const kata = q.split(/\s+/);
    return opsi.filter((o) => {
      const hay = normalisasi(`${o.label} ${o.cari ?? ""}`);
      return kata.every((k) => hay.includes(k));
    });
  }, [opsi, ketik]);

  useEffect(() => {
    if (!terbuka) return;
    const tutupLuar = (e: PointerEvent) => {
      if (!wadahRef.current?.contains(e.target as Node)) {
        setTerbuka(false);
        setKetik(null);
      }
    };
    document.addEventListener("pointerdown", tutupLuar);
    return () => document.removeEventListener("pointerdown", tutupLuar);
  }, [terbuka]);

  useEffect(() => {
    if (!sorotDariKeyboardRef.current) return;
    sorotDariKeyboardRef.current = false;
    daftarRef.current
      ?.querySelector(`[data-sorot="1"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [sorot, terbuka]);

  function buka() {
    if (disabled || terbuka) return;
    // Langsung kosong siap ketik (perintah user 20 Des 2026):
    // nama terpilih tidak perlu dihapus dulu. Pilihan lama tetap
    // tersimpan di `nilai` dan tampil lagi bila ditutup tanpa
    // memilih; labelnya menjadi placeholder selama terbuka.
    const kotak = wadahRef.current?.getBoundingClientRect();
    if (kotak) {
      const bawah = window.innerHeight - kotak.bottom - 12;
      const atas = kotak.top - 12;
      const naik = bawah < 280 && atas > bawah;
      setKeAtas(naik);
      setTinggiMaks(Math.max(160, Math.min(360, naik ? atas : bawah)));
    }
    setKetik("");
    setTerbuka(true);
    setSorot(Math.max(0, opsi.findIndex((o) => o.nilai === nilai)));
  }

  function pilih(o: OpsiPilihCari) {
    setNilaiDalam(o.nilai);
    onUbah?.(o.nilai);
    setKetik(null);
    setTerbuka(false);
  }

  return (
    <div ref={wadahRef} className={`${styles.wadah} ${className ?? ""}`} style={style}>
      {name ? <input type="hidden" name={name} value={nilai} /> : null}
      <input
        type="text"
        role="combobox"
        aria-expanded={terbuka}
        aria-controls={`${idDasar}-daftar`}
        aria-activedescendant={
          terbuka && tersaring[sorot] ? `${idDasar}-opsi-${sorot}` : undefined
        }
        aria-label={ariaLabel}
        aria-required={required || undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={terbuka && terpilih ? terpilih.label : placeholder}
        value={teksTampil}
        onFocus={() => {
          buka();
        }}
        onClick={buka}
        onChange={(e) => {
          setKetik(e.target.value);
          setTerbuka(true);
          setSorot(0);
        }}
        onBlur={() => {
          // Beri jeda agar klik/sentuh opsi sempat tercatat.
          window.setTimeout(() => {
            setTerbuka(false);
            setKetik(null);
          }, 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!terbuka) buka();
            else {
              sorotDariKeyboardRef.current = true;
              setSorot((s) => Math.min(s + 1, tersaring.length - 1));
            }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            sorotDariKeyboardRef.current = true;
            setSorot((s) => Math.max(s - 1, 0));
          } else if (e.key === "Enter") {
            if (terbuka && tersaring[sorot]) {
              e.preventDefault();
              pilih(tersaring[sorot]);
            }
          } else if (e.key === "Escape") {
            setTerbuka(false);
            setKetik(null);
          }
        }}
      />
      {/* Chevron "v" garis tipis persis pola select asli aplikasi
          (layanan.css: 16px, stroke 1.7, kanan 12px), bukan
          segitiga kecil. Perintah user 21 Des 2026. */}
      <span className={styles.panah} aria-hidden="true">
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </span>
      {terbuka && !disabled ? (
        <ul
          ref={daftarRef}
          id={`${idDasar}-daftar`}
          role="listbox"
          aria-label={ariaLabel}
          className={`${styles.daftar} ${keAtas ? styles.daftarKeAtas : ""}`}
          style={{ maxHeight: tinggiMaks }}
        >
          {tersaring.length === 0 ? (
            <li className={styles.kosong} role="option" aria-selected="false">
              Tidak ada yang cocok. Coba kata lain.
            </li>
          ) : (
            tersaring.map((o, i) => (
              <li
                key={`${o.nilai}-${i}`}
                id={`${idDasar}-opsi-${i}`}
                role="option"
                aria-selected={o.nilai === nilai}
                data-sorot={i === sorot ? "1" : undefined}
                className={`${styles.opsi} ${i === sorot ? styles.sorot : ""} ${
                  o.nilai === nilai ? styles.terpilih : ""
                }`}
                onMouseDown={(e) => {
                  // Cegah blur kolom sebelum klik tercatat (desktop).
                  // Sentuhan untuk menggulir tidak memicu mousedown
                  // sampai jari terangkat tanpa bergeser, jadi daftar
                  // enak di-scroll di HP tanpa ikut memilih.
                  e.preventDefault();
                }}
                onClick={() => pilih(o)}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setSorot(i);
                }}
              >
                <span>{o.label}</span>
                <span
                  aria-hidden="true"
                  className={`${styles.radio} ${
                    o.nilai === nilai ? styles.radioTerpilih : ""
                  }`}
                />
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
