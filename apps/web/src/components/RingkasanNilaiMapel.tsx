import { formatNilai, type RingkasanMapel } from "@/lib/data/diniyyah";
import styles from "./ringkasan-nilai-mapel.module.css";

/** Susunan nilai yang sama untuk detail santri dan ringkasan pengajar. */
export default function RingkasanNilaiMapel({
  ringkasan,
  className,
}: {
  ringkasan: RingkasanMapel;
  className?: string;
}) {
  const nilai = [
    { label: "Harian", angka: ringkasan.rataHarian, jumlah: ringkasan.jumlahNilaiHarian },
    { label: "Ujian gasal", angka: ringkasan.ujianGasal },
    { label: "Ujian genap", angka: ringkasan.ujianGenap },
    { label: "Gabungan", angka: ringkasan.rataGabungan },
  ];

  return (
    <article className={`${styles.root} ${className ?? ""}`}>
      <h3>{ringkasan.mapel}</h3>
      <dl className={styles.scores} aria-label={`Nilai ${ringkasan.mapel}`}>
        {nilai.map(({ label, angka, jumlah }) => (
          <div key={label} className={`${styles.score} ${label === "Gabungan" ? styles.combined : ""}`}>
            <dt>{label}</dt>
            <dd>
              <strong>{formatNilai(angka)}</strong>
              {jumlah !== undefined && jumlah > 0 && <small>{jumlah} nilai</small>}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
