import PenjagaModul from "@/components/PenjagaModul";
import InformasiPondok from "@/components/InformasiPondok";
export default function HalamanInformasi() {
  return (
    <PenjagaModul modul="laporan">
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Informasi Pondok</h1><p className="subjudul">Pengumuman dan kabar terbaru dari pondok.</p></div></header>
      <InformasiPondok />
    </PenjagaModul>
  );
}
