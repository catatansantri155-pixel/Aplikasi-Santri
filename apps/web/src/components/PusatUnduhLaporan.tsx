"use client";
import { useEffect, useMemo, useState } from "react";
import PilihCari from "@/components/PilihCari";
import { ambilProfilLogin } from "@/lib/sesi";
import { daftarSesiUntukPeran, sesiBolehDilihat, bolehAksesModul } from "@/lib/akses";
import type { Peran } from "@/lib/peran";
import { ambilDaftarSantri, supabaseTerhubung, type Santri } from "@/lib/data/santri";
import { ambilRiwayatKehadiranSantri } from "@/lib/data/kehadiran";
import { ambilSetoranSantri, ambilUjianSemester } from "@/lib/data/hifzh";
import { ambilNilaiHarianSantri, ambilNilaiUjianSantri, ambilSemester } from "@/lib/data/diniyyah";
import { ambilCatatanSantri } from "@/lib/data/catatan";
import { daftarIzin } from "@/lib/data/perizinan";
import { daftarTagihan } from "@/lib/data/keuangan";
import { ambilSehat } from "@/lib/data/pondok-layanan";
import { SEMUA_PERIODE, batasPeriode, cocokPeriode, type FilterPeriode as Periode } from "@/lib/filter-periode";
import { bagian, seluruhHalaman, labelPeriodeLaporan, type BagianLaporan, type DokumenLaporan } from "@/lib/laporan-unduh";
import { daftarSantriLaporan, kehadiranLaporan, setoranLaporan, ujianHifzhLaporan, nilaiHarianLaporan, nilaiUjianLaporan, catatanLaporan, izinLaporan, tagihanLaporan, kesehatanLaporan } from "@/lib/laporan-bagian";
import FilterPeriode from "@/components/FilterPeriode";
import TombolLaporan from "@/components/TombolLaporan";
import { PenandaMuat } from "@/components/Muat";
import styles from "./pusat-unduh.module.css";

type Jenis = "santri"|"kehadiran"|"setoran"|"ujian-hifzh"|"harian"|"ujian-diniyyah"|"catatan"|"izin"|"tagihan"|"kesehatan";
const jenis: {id:Jenis;label:string;periode?:boolean;semester?:boolean}[]=[
  {id:"santri",label:"Daftar santri"},
  {id:"kehadiran",label:"Riwayat kehadiran",periode:true},
  {id:"setoran",label:"Setoran hafalan",periode:true},
  {id:"ujian-hifzh",label:"Tes hifzh per juz",semester:true},
  {id:"harian",label:"Nilai harian diniyyah",periode:true},
  {id:"ujian-diniyyah",label:"Nilai ujian diniyyah",semester:true},
  {id:"catatan",label:"Catatan musyrif",periode:true},
  {id:"izin",label:"Perizinan",periode:true},
  {id:"tagihan",label:"Keuangan / SPP",periode:true},
  {id:"kesehatan",label:"Kesehatan",periode:true},
];
function gabung(sections:BagianLaporan[]):BagianLaporan[]{
  const map=new Map<string,BagianLaporan>();
  for(const b of sections){const lama=map.get(b.judul);
    if(lama){lama.baris.push(...b.baris);if(lama.santriIds&&b.santriIds)lama.santriIds.push(...b.santriIds);}
    else map.set(b.judul,{...b,baris:[...b.baris],santriIds:b.santriIds?[...b.santriIds]:undefined});
  }return [...map.values()];
}
export default function PusatUnduhLaporan(){
  const contoh=!supabaseTerhubung(),[profil,setProfil]=useState<Peran|null>(null),[santri,setSantri]=useState<Santri[]>([]),[memuat,setMemuat]=useState(true),[galat,setGalat]=useState(""),[ulang,setUlang]=useState(0);
  const [modul,setModul]=useState<Jenis>("santri"),[scope,setScope]=useState("semua"),[kelasId,setKelasId]=useState(""),[santriId,setSantriId]=useState(""),[periode,setPeriode]=useState<Periode>(SEMUA_PERIODE);
  const [semesters,setSemesters]=useState<Awaited<ReturnType<typeof ambilSemester>>["data"]>([]),[semesterId,setSemesterId]=useState("");
  useEffect(()=>{let aktif=true;setMemuat(true);setGalat("");
    (async()=>{const p=contoh?"admin":(await ambilProfilLogin())?.peran;
      if(!p)throw Error("Profil akun belum tersedia. Masuk ulang untuk memperoleh akses.");
      const [s,sem]=await Promise.all([ambilDaftarSantri(),ambilSemester()]);
      if(aktif){setProfil(p);setSantri(s.data);setSemesters(sem.data);setSemesterId(sem.data[0]?.id??"");}
    })().catch(e=>{if(aktif)setGalat(e instanceof Error?e.message:"Data belum dapat dimuat.");}).finally(()=>{if(aktif)setMemuat(false);});return()=>{aktif=false};
  },[contoh,ulang]);
  const boleh=jenis.filter(j=>{
    if(!profil)return false;
    if(j.id==="setoran"||j.id==="ujian-hifzh")return sesiBolehDilihat(profil,"hifzh");
    if(j.id==="harian"||j.id==="ujian-diniyyah")return sesiBolehDilihat(profil,"diniyyah");
    if(j.id==="izin"||j.id==="tagihan"||j.id==="kesehatan")return !contoh&&bolehAksesModul(profil,j.id==="izin"?"perizinan":j.id==="tagihan"?"keuangan":"kesehatan");
    return true; // matches detail-santri visibility for attendance and musyrif notes
  });
  const aktif=boleh.find(j=>j.id===modul);
  const kelas=useMemo(()=>[...new Map(santri.map(s=>[s.kelasId,s.kelasNama])).entries()].sort((a,b)=>a[1].localeCompare(b[1])),[santri]);
  const pilihan=scope==="kelas"?santri.filter(s=>s.kelasId===kelasId):scope==="santri"?santri.filter(s=>s.id===santriId):santri;
  const area=scope==="kelas"?(kelas.find(k=>k[0]===kelasId)?.[1]??"Pilih kelas"):scope==="santri"?(santri.find(s=>s.id===santriId)?.nama??"Pilih santri"):profil==="wali"?"Anak tertaut ke akun":"Seluruh santri aktif berizin (pondok)";
  const judul=aktif?.label??"Laporan";
  const cakupan=area+(aktif?.periode?" · "+labelPeriodeLaporan(periode):aktif?.semester?" · "+(semesters.find(s=>s.id===semesterId)?.nama??"Pilih semester"):"");
  const siap=!!aktif&&!!profil&&!memuat&&!galat&&pilihan.length>0&&(!aktif.semester||!!semesterId);
  async function buat():Promise<DokumenLaporan>{
    if(!siap||!profil)throw Error("Lengkapi cakupan dan jenis laporan.");
    // Recheck the authenticated role on click; rely on the original RLS query for row access.
    if(!contoh&&(await ambilProfilLogin())?.peran!==profil)throw Error("Sesi akun berubah. Muat ulang laporan.");
    if(aktif?.periode)batasPeriode(periode);
    const ids=new Set(pilihan.map(s=>s.id));
    if(modul==="santri")return {judul,cakupan,contoh,bagian:[daftarSantriLaporan(pilihan)]};
    if(modul==="izin"||modul==="tagihan"||modul==="kesehatan"){
      const b=modul==="izin"?izinLaporan((await seluruhHalaman(h=>daftarIzin("semua",periode,h))).filter(r=>ids.has(r.santri_id))):
        modul==="tagihan"?tagihanLaporan((await seluruhHalaman(h=>daftarTagihan("semua",periode,"",h))).filter(r=>ids.has(r.santri_id))):
        kesehatanLaporan((await seluruhHalaman(h=>ambilSehat(periode,"semua","",false,h))).filter(r=>ids.has(r.santri_id)));
      return {judul,cakupan,contoh,bagian:[b]};
    }
    let sections:BagianLaporan[]=[],count=0;
    // Limited concurrency avoids a burst of requests. No partially downloaded report.
    for(let i=0;i<pilihan.length;i+=4){
      const batch=await Promise.all(pilihan.slice(i,i+4).map(async(s):Promise<BagianLaporan>=>{
        const milik=<T extends {santriId:string}>(rows:T[])=>rows.filter(r=>r.santriId===s.id);
        const tanggal=<T extends {tanggal:string;santriId:string}>(rows:T[])=>milik(rows).filter(r=>cocokPeriode(r.tanggal,periode));
        if(modul==="kehadiran"){const h=await ambilRiwayatKehadiranSantri(s.id,true);return kehadiranLaporan(tanggal(h.data).filter(b=>daftarSesiUntukPeran(profil).includes(b.sesiJenis)),[s]);}
        if(modul==="setoran"){const h=await ambilSetoranSantri(s.id,null);return setoranLaporan(milik(h.data).filter(r=>cocokPeriode(r.tanggalMasehi,periode)),[s]);}
        if(modul==="ujian-hifzh"){const h=await ambilUjianSemester(s.id,semesterId);return ujianHifzhLaporan(milik(h.data).filter(r=>!r.semesterId||r.semesterId===semesterId),[s]);}
        if(modul==="harian"){const h=await ambilNilaiHarianSantri(s.id);return nilaiHarianLaporan(tanggal(h.data),[s]);}
        if(modul==="ujian-diniyyah"){const h=await ambilNilaiUjianSantri(s.id);return nilaiUjianLaporan(milik(h.data).filter(r=>r.semesterId===semesterId),[s]);}
        const h=await ambilCatatanSantri(s.id);return catatanLaporan(tanggal(h.data),[s]);
      }));
      count+=batch.reduce((n,b)=>n+b.baris.length,0);
      if(count>5000)throw Error("Laporan melebihi 5.000 baris. Pilih kelas, santri, atau periode yang lebih sempit.");
      sections=sections.concat(batch);
    }
    return {judul,cakupan,contoh,bagian:[bagian("Ringkasan cakupan",["Jumlah santri dipilih","Jumlah catatan"],[[pilihan.length,count]]),...gabung(sections)]};
  }
  return <section className={styles.root}>
    <h2>Laporan terperinci</h2><p>Pilih data, cakupan, dan periode. File hanya berisi data yang diizinkan untuk akun ini.</p>
    {memuat?<PenandaMuat teks="Memuat pilihan laporan…"/>:galat?<div role="alert"><p>{galat}</p><button className="tombol tombol-sekunder" onClick={()=>setUlang(n=>n+1)}>Coba lagi</button></div>:<>
      {contoh&&<p role="note">DATA CONTOH · FIKSI</p>}
      <div className={styles.grid}>
        <label>Jenis laporan<select aria-label="Jenis laporan" value={modul} onChange={e=>setModul(e.target.value as Jenis)}>{boleh.map(j=><option key={j.id} value={j.id}>{j.label}</option>)}</select></label>
        <label>Cakupan<select aria-label="Pilih cakupan laporan" value={scope} onChange={e=>setScope(e.target.value)}><option value="semua">{profil==="wali"?"Semua anak tertaut":"Seluruh pondok (santri aktif berizin)"}</option><option value="kelas">Per kelas</option><option value="santri">Per santri</option></select></label>
        {scope==="kelas"&&<label>Kelas<PilihCari ariaLabel="Kelas laporan" nilai={kelasId} onUbah={setKelasId} placeholder="Ketik nama kelas…" opsi={[{nilai:"",label:"Pilih kelas"},...kelas.map(([id,n])=>({nilai:id,label:n}))]} /></label>}
        {scope==="santri"&&<label>Santri<PilihCari ariaLabel="Santri laporan" nilai={santriId} onUbah={setSantriId} placeholder="Ketik nama atau NIS…" opsi={[{nilai:"",label:"Pilih santri"},...santri.map(s=>({nilai:s.id,label:`${s.nama} · ${s.kelasNama}${s.nis?" · "+s.nis:""}`,cari:`${s.nis??""} ${s.namaAyahWali??""}`}))]} /></label>}
        {aktif?.semester&&<label>Semester<PilihCari ariaLabel="Semester laporan" nilai={semesterId} onUbah={setSemesterId} placeholder="Ketik nama semester…" opsi={[{nilai:"",label:"Pilih semester"},...semesters.map(s=>({nilai:s.id,label:s.nama}))]} /></label>}
        {aktif?.periode&&<div className={styles.period}><FilterPeriode nilai={periode} onUbah={setPeriode}/></div>}
      </div>
      <p className={styles.count} role="status">{pilihan.length} santri dalam cakupan</p>
      <TombolLaporan key={modul+scope+kelasId+santriId+semesterId+periode.mode+periode.nilai} laporan={{judul,cakupan,contoh,bagian:[]}} muat={buat} nonaktif={!siap}/>
    </>}
  </section>;
}
