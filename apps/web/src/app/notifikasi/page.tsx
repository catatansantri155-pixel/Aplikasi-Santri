import ui from "../pendukung-ui.module.css";
import PenjagaModul from "@/components/PenjagaModul";
import PusatNotifikasi from "@/components/PusatNotifikasi";
export default function HalamanNotifikasi() {
  return (
    <PenjagaModul modul="laporan">
      <div className={`${ui.root} ${ui.notifikasi}`}><PusatNotifikasi /></div>
    </PenjagaModul>
  );
}
