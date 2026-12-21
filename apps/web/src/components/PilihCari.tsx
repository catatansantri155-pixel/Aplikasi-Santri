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
 * opsi terang bergaris pemisah, radio kanan hijau lembut untuk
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
  const [tinggiMaks, setTinggiMaks] = useState(320);
  const [ketik, setKetik] = useState<string | null>(null);
  const [sorot, setSorot] = useState(0);
  const [nilaiDalam, setNilaiDalam] = useState(nilaiAwal);
  const nilai = nilaiLuar ?? nilaiDalam;
  const wadahRef = useRef<HTMLDivElement>(null);
  const daftarRef = useRef<HTMLUListElement>(null);
  const blurTimerRef = useRef<number | undefined>(undefined);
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
    const daftar = daftarRef.current;
    const item = daftar?.querySelector(`[data-sorot="1"]`);
    if (!daftar || !item) return;
    const panel = daftar.getBoundingClientRect();
    const kotak = item.getBoundingClientRect();
    if (kotak.top < panel.top) daftar.scrollTop -= panel.top - kotak.top;
    else if (kotak.bottom > panel.bottom) daftar.scrollTop += kotak.bottom - panel.bottom;
  }, [sorot, terbuka]);

  // Follow the visible viewport when the mobile keyboard opens.
  // Reserve the space occupied by the bottom navigation instead of
  // forcing a tall list over it.
  useEffect(() => {
    if (!terbuka) return;
    function ukurRuang() {
      const kotak = wadahRef.current?.getBoundingClientRect();
      if (!kotak) return;
      const viewport = window.visualViewport;
      const tepiAtas = viewport?.offsetTop ?? 0;
      let tepiBawah = tepiAtas + (viewport?.height ?? window.innerHeight);
      const nav = document.querySelector(".nav-bawah")?.getBoundingClientRect();
      if (nav && nav.height > 0 && nav.top > kotak.bottom && nav.top < tepiBawah) {
        tepiBawah = nav.top;
      }
      const bawah = tepiBawah - kotak.bottom - 14;
      const atas = kotak.top - tepiAtas - 14;
      const naik = bawah < 240 && atas > bawah;
      setKeAtas(naik);
      setTinggiMaks(Math.max(0, Math.min(320, naik ? atas : bawah)));
    }
    ukurRuang();
    window.addEventListener("resize", ukurRuang);
    window.addEventListener("scroll", ukurRuang, { passive: true });
    window.visualViewport?.addEventListener("resize", ukurRuang);
    window.visualViewport?.addEventListener("scroll", ukurRuang);
    return () => {
      window.removeEventListener("resize", ukurRuang);
      window.removeEventListener("scroll", ukurRuang);
      window.visualViewport?.removeEventListener("resize", ukurRuang);
      window.visualViewport?.removeEventListener("scroll", ukurRuang);
    };
  }, [terbuka]);

  useEffect(() => () => window.clearTimeout(blurTimerRef.current), []);

  function buka() {
    window.clearTimeout(blurTimerRef.current);
    if (disabled || terbuka) return;
    // Keep the current value until an option is chosen.
    setKetik("");
    setTerbuka(true);
    sorotDariKeyboardRef.current = true;
    setSorot(Math.max(0, opsi.findIndex((o) => o.nilai === nilai)));
  }

  function pilih(o: OpsiPilihCari) {
    window.clearTimeout(blurTimerRef.current);
    setNilaiDalam(o.nilai);
    onUbah?.(o.nilai);
    setKetik(null);
    setTerbuka(false);
  }

  return (
    <div ref={wadahRef} className={`${styles.wadah} ${className ?? ""}`} style={style} data-terbuka={terbuka} data-disabled={!!disabled}>
      {name ? <input type="hidden" name={name} value={nilai} /> : null}
      <input
        type="text"
        className={styles.masukan}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={terbuka}
        aria-controls={terbuka ? `${idDasar}-daftar` : undefined}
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
          window.clearTimeout(blurTimerRef.current);
          blurTimerRef.current = window.setTimeout(() => {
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
              setSorot((s) => Math.max(0, Math.min(s + 1, tersaring.length - 1)));
            }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!terbuka) buka();
            else {
              sorotDariKeyboardRef.current = true;
              setSorot((s) => Math.max(s - 1, 0));
            }
          } else if (e.key === "Enter") {
            if (terbuka) {
              e.preventDefault();
              if (tersaring[sorot]) pilih(tersaring[sorot]);
            }
          } else if (e.key === "Escape" && terbuka) {
            e.preventDefault();
            e.stopPropagation();
            setTerbuka(false);
            setKetik(null);
          }
        }}
      />
      <svg className={styles.panah} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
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
            <li className={styles.kosong} role="option" aria-selected="false" aria-disabled="true">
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
                onClick={(e) => {
                  // The combobox is often nested in a label. Prevent
                  // the label's default activation from reopening it.
                  e.preventDefault();
                  pilih(o);
                }}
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
