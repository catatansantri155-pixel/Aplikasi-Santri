export type KotakPanduan = {
  top: number;
  left: number;
  width: number;
  height: number;
};
export type LetakPanduan = {
  top: number;
  left: number;
  maxHeight: number;
};

const JARAK = 10;
const TEPI = 10;
const batasi = (nilai: number, min: number, max: number) =>
  Math.max(min, Math.min(nilai, Math.max(min, max)));

/** Potong bingkai ke viewport; bagian di dalam bingkai tidak diredupkan. */
export function kotakSorot(
  target: KotakPanduan,
  layar: KotakPanduan,
): KotakPanduan | null {
  if (target.width <= 0 || target.height <= 0) return null;
  const top = Math.max(layar.top, target.top - 5);
  const left = Math.max(layar.left, target.left - 5);
  const right = Math.min(layar.left + layar.width, target.left + target.width + 5);
  const bottom = Math.min(layar.top + layar.height, target.top + target.height + 5);
  return right > left && bottom > top
    ? { top, left, width: right - left, height: bottom - top }
    : null;
}

/** Utamakan tepat di bawah target; jangan menutup target pada layar sempit. */
export function letakPanduan(
  sorot: KotakPanduan | null,
  layar: KotakPanduan,
  lebar: number,
  tinggi: number,
): LetakPanduan {
  const xMin = layar.left + TEPI, xMax = layar.left + layar.width - TEPI;
  const yMin = layar.top + TEPI, yMax = layar.top + layar.height - TEPI;
  const tinggiLayar = Math.max(0, yMax - yMin);
  if (!sorot) {
    return {
      left: batasi(layar.left + (layar.width - lebar) / 2, xMin, xMax - lebar),
      top: yMin + Math.max(0, (tinggiLayar - tinggi) / 2),
      maxHeight: tinggiLayar,
    };
  }

  const bottom = sorot.top + sorot.height;
  const right = sorot.left + sorot.width;
  const bawah = Math.max(0, yMax - bottom - JARAK);
  const atas = Math.max(0, sorot.top - JARAK - yMin);
  const kiri = sorot.left - JARAK - xMin;
  const kanan = xMax - right - JARAK;
  const left = batasi(sorot.left + (sorot.width - lebar) / 2, xMin, xMax - lebar);

  if (bawah >= tinggi)
    return { left, top: bottom + JARAK, maxHeight: bawah };
  if (atas >= tinggi)
    return { left, top: sorot.top - JARAK - tinggi, maxHeight: atas };

  // Navigasi samping desktop atau target tinggi: gunakan sisi yang cukup lebar.
  if (kanan >= lebar || kiri >= lebar) {
    return {
      left: kanan >= lebar ? right + JARAK : sorot.left - JARAK - lebar,
      top: batasi(sorot.top, yMin, yMax - tinggi),
      maxHeight: tinggiLayar,
    };
  }
  // Ruang sangat pendek: bagian isi kartu dapat digulir.
  return bawah >= atas
    ? { left, top: bottom + JARAK, maxHeight: bawah }
    : { left, top: sorot.top - JARAK - Math.min(tinggi, atas), maxHeight: atas };
}
