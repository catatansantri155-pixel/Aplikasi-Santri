/**
 * Halaman Ekstrakurikuler — meniru struktur app/diniyyah/page.tsx.
 *
 * Gerbang peran modul (src/lib/akses.ts): hanya admin & pengajar
 * ekstrakurikuler yang melihat isi halaman ini.
 */
import PenjagaModul from "@/components/PenjagaModul";
import IsiHalamanEkstrakurikuler from "./IsiEkstrakurikuler";

export default function HalamanEkstrakurikuler() {
  return (
    <PenjagaModul modul="ekstrakurikuler">
      <IsiHalamanEkstrakurikuler />
    </PenjagaModul>
  );
}
