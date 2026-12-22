/** Halaman Ekstrakurikuler — tab mengikuti query URL seperti Diniyyah. */
import PenjagaModul from "@/components/PenjagaModul";
import IsiHalamanEkstrakurikuler, { type TabEkstrakurikuler } from "./IsiEkstrakurikuler";

export default async function HalamanEkstrakurikuler({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab: mentah } = await searchParams;
  const tab: TabEkstrakurikuler | null =
    mentah === "harian" || mentah === "ujian" || mentah === "ringkasan" ? mentah : null;
  return (
    <PenjagaModul modul="ekstrakurikuler">
      <IsiHalamanEkstrakurikuler tab={tab} />
    </PenjagaModul>
  );
}
