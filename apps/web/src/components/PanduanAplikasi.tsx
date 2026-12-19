"use client";
import {
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { langkahPanduan } from "@/lib/panduan";
import { klaimPanduan } from "@/lib/data/panduan";
import type { Peran } from "@/lib/peran";
import { Ikon } from "@/components/Ikon";
import { kotakSorot, letakPanduan, type KotakPanduan, type LetakPanduan } from "@/lib/panduan-posisi";

type TataLetak = { indeks: number; sorot: KotakPanduan | null; letak: LetakPanduan };
export default function PanduanAplikasi({
  profil,
  siap,
}: {
  profil: { id?: string; peran: Peran } | null;
  siap: boolean;
}) {
  const [buka, setBuka] = useState(false),
    [indeks, setIndeks] = useState(0),
    [tataLetak, setTataLetak] = useState<TataLetak | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    panel = useRef<HTMLDivElement>(null),
    judul = useRef<HTMLHeadingElement>(null),
    klaim = useRef(new Map<string, Promise<boolean>>()),
    ditayangkan = useRef(new Set<string>());
  const langkah = useMemo(
    () => (profil ? langkahPanduan(profil.peran) : []),
    [profil?.peran],
  );
  useEffect(() => {
    if (!profil?.id || !siap) return;
    let hidup = true;
    const url = new URL(window.location.href);
    if (url.searchParams.get("panduan") === "ulang") {
      url.searchParams.delete("panduan");
      window.history.replaceState(
        window.history.state,
        "",
        url.pathname + url.search + url.hash,
      );
      ditayangkan.current.add(profil.id);
      void klaimPanduan(profil.id).catch(() => {});
      setIndeks(0);
      setBuka(true);
      return;
    }
    if (ditayangkan.current.has(profil.id)) return;
    if (!klaim.current.has(profil.id))
      klaim.current.set(profil.id, klaimPanduan(profil.id));
    klaim.current
      .get(profil.id)!
      .then((pertama) => {
        if (hidup && pertama && !ditayangkan.current.has(profil.id!)) {
          ditayangkan.current.add(profil.id!);
          setIndeks(0);
          setBuka(true);
        }
      })
      .catch(() => {
        /* Gangguan panduan tidak mengunci layanan. Buka manual lewat Akun. */
      });
    return () => {
      hidup = false;
    };
  }, [profil?.id, siap]);
  useLayoutEffect(() => {
    if (!buka) return;
    const d = dialog.current,
      fokus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    if (d && !d.open) d.showModal();
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d?.close();
      document.body.style.overflow = lama;
      fokus?.focus({ preventScroll: true });
    };
  }, [buka]);
  useLayoutEffect(() => {
    if (!buka) return;
    const target = langkah[indeks]?.target;
    const selector =
      target === "navigasi"
        ? '[data-panduan="navigasi-pc"], [data-panduan="navigasi-mobile"]'
        : `[data-panduan="${target}"]`;
    const cariTarget = () => target
      ? Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
          (e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0,
        )
      : undefined;
    let frame = 0;
    const posisi = () => {
      const kartu = panel.current;
      if (!kartu) return;
      const vp = window.visualViewport;
      const layar = {
        top: vp?.offsetTop ?? 0,
        left: vp?.offsetLeft ?? 0,
        width: vp?.width ?? innerWidth,
        height: vp?.height ?? innerHeight,
      };
      const el = cariTarget();
      const sorot = el ? kotakSorot(el.getBoundingClientRect(), layar) : null;
      const isi = kartu.querySelector<HTMLElement>(".panduan-isi-scroll");
      // Ukur tinggi alami, termasuk konten yang sedang terpotong oleh batas tinggi.
      const tinggi = kartu.offsetHeight + (isi ? Math.max(0, isi.scrollHeight - isi.clientHeight) : 0);
      const letak = letakPanduan(sorot, layar, kartu.offsetWidth, tinggi);
      const berikut = { indeks, sorot, letak };
      setTataLetak((lama) => JSON.stringify(lama) === JSON.stringify(berikut) ? lama : berikut);
    };
    const jadwalkan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(posisi);
    };
    cariTarget()?.scrollIntoView({
      behavior: "instant",
      block: innerWidth <= 640 ? "start" : "center",
      inline: "nearest",
    });
    posisi();
    jadwalkan();
    const pengamat = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(jadwalkan)
      : null;
    if (panel.current) pengamat?.observe(panel.current);
    const el = cariTarget();
    if (el) pengamat?.observe(el);
    window.addEventListener("resize", jadwalkan);
    window.addEventListener("scroll", jadwalkan, true);
    window.visualViewport?.addEventListener("resize", jadwalkan);
    window.visualViewport?.addEventListener("scroll", jadwalkan);
    judul.current?.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      pengamat?.disconnect();
      window.removeEventListener("resize", jadwalkan);
      window.removeEventListener("scroll", jadwalkan, true);
      window.visualViewport?.removeEventListener("resize", jadwalkan);
      window.visualViewport?.removeEventListener("scroll", jadwalkan);
    };
  }, [buka, indeks, langkah]);
  const posisi = tataLetak?.indeks === indeks ? tataLetak : null;
  const sorot = posisi?.sorot;
  if (!buka || !langkah.length) return null;
  return (
    <dialog
      ref={dialog}
      className="panduan-dialog"
      aria-labelledby="panduan-judul"
      aria-describedby="panduan-isi"
      onCancel={(e) => {
        e.preventDefault();
        setBuka(false);
      }}
    >
      {sorot ? (
        <div
          className="panduan-sorot"
          aria-hidden="true"
          style={{
            top: sorot.top,
            left: sorot.left,
            width: sorot.width,
            height: sorot.height,
          }}
        />
      ) : <div className="panduan-redup" aria-hidden="true" />}
      <div
        ref={panel}
        className={`panduan-panel${posisi ? "" : " panduan-tengah"}`}
        style={
          {
            "--kemajuan-panduan": `${((indeks + 1) / langkah.length) * 100}%`,
            ...(posisi ? {
              top: posisi.letak.top,
              left: posisi.letak.left,
              "--ruang-panduan": `${posisi.letak.maxHeight}px`,
            } : {}),
          } as CSSProperties
        }
      >
        <div className="panduan-atasan">
          <span>
            Panduan penggunaan
          </span>
          <span>
            {indeks + 1} / {langkah.length}
          </span>
        </div>
        <div className="panduan-progres" aria-hidden="true"><span /></div>
        <div className="panduan-isi-scroll" key={indeks}>
          <div className="panduan-langkah-judul">
            <span className="panduan-ikon"><Ikon nama={langkah[indeks]?.ikon ?? "bintang"} ukuran={17} /></span>
            <h2 id="panduan-judul" ref={judul} tabIndex={-1}>
              {langkah[indeks]?.judul}
            </h2>
          </div>
          <p id="panduan-isi">{langkah[indeks]?.isi}</p>
        </div>
        <div className="panduan-aksi">
          <button type="button" className="panduan-lewati" aria-label="Lewati panduan" onClick={() => setBuka(false)}>
            Lewati
          </button>
          <div>
            {indeks > 0 && (
              <button
                type="button"
                className="tombol tombol-sekunder"
                onClick={() => setIndeks((i) => i - 1)}
              >
                Kembali
              </button>
            )}
            <button
              type="button"
              className="tombol"
              onClick={() =>
                indeks === langkah.length - 1
                  ? setBuka(false)
                  : setIndeks((i) => i + 1)
              }
            >
              {indeks === langkah.length - 1 ? "Mulai gunakan" : "Lanjut"}
              <Ikon nama="chevron-kanan" ukuran={16} />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
