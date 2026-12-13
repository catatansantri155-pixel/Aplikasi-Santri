import { Ikon as IkonMaster } from "@/components/Ikon";
import PenjagaModul from "@/components/PenjagaModul";
import InformasiPondok from "@/components/InformasiPondok";
export default function HalamanInformasi() {
  return (
    <PenjagaModul modul="laporan">
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Informasi Terbaru dari Pondok</h1><p className="subjudul">Pengumuman dan kabar terbaru dari pondok.</p></div><span className="master-modul-ikon"><IkonMaster nama="catatan" ukuran={42} tebal={1.5} /></span></header>
      <InformasiPondok />
    </PenjagaModul>
  );
}
