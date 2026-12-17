import ui from "../pendukung-ui.module.css";
import PenjagaModul from "@/components/PenjagaModul";
import Modul from "@/components/KelolaBanner";
export default function Page() {
  return (
    <PenjagaModul modul="admin">
      <div className={`${ui.root} ${ui.banner}`}><Modul /></div>
    </PenjagaModul>
  );
}
