"use client";
import { useState, useRef, useMemo } from "react";
import { Ikon } from "@/components/Ikon";
import { csvLaporan, namaFileLaporan, simpanUnduhan, saringLaporan, pilihanCakupan, type DokumenLaporan } from "@/lib/laporan-unduh";
import styles from "./tombol-laporan.module.css";

export default function TombolLaporan({ laporan, muat, nonaktif=false, saring=false, pilihan }: {
  laporan:DokumenLaporan; muat?:()=>Promise<DokumenLaporan>; nonaktif?:boolean; saring?:boolean;
  pilihan?: {nilai:string;label:string}[];
}) {
  const [format,setFormat]=useState<"csv"|"pdf"|null>(null), [pesan,setPesan]=useState(""), [galat,setGalat]=useState(false), [pilih,setPilih]=useState("");
  const kunci=useRef(false);
  const opsi=useMemo(()=>pilihan??(saring?pilihanCakupan(laporan.bagian):[]),[pilihan,saring,laporan.bagian]);
  const cakupan=opsi.some(o=>o.nilai===pilih)?pilih:"";
  async function unduh(f:"pdf"|"csv"){
    if(kunci.current||nonaktif)return;
    kunci.current=true;setFormat(f);setPesan("");setGalat(false);
    try {
      const d=saringLaporan(muat?await muat():laporan,cakupan);
      if(!d.bagian.length||!d.bagian.some(b=>b.baris.length))throw Error("Tidak ada data sesuai cakupan laporan.");
      const blob=f==="csv"?new Blob([csvLaporan(d)],{type:"text/csv;charset=utf-8"}):await (await import("@/lib/laporan-pdf")).pdfLaporan(d);
      simpanUnduhan(blob,namaFileLaporan(d.judul+" "+d.cakupan,f));
      setPesan("File "+f.toUpperCase()+" siap diunduh.");
    }catch(e){setGalat(true);setPesan(e instanceof Error?e.message:"Unduhan gagal dibuat. Coba lagi.");}
    finally{kunci.current=false;setFormat(null);}
  }
  return <div className={styles.root} aria-label={"Unduh "+laporan.judul}>
    <div className={styles.top}>
      <div className={styles.info}><strong>Unduh laporan</strong><small>{laporan.cakupan}</small></div>
      {opsi.length>0&&<select className={styles.select} aria-label={"Cakupan "+laporan.judul} value={cakupan} disabled={!!format||nonaktif} onChange={e=>setPilih(e.target.value)}>
        <option value="">Semua data sesuai filter</option>{opsi.map(o=><option value={o.nilai} key={o.nilai}>{o.label}</option>)}
      </select>}
      <div className={styles.actions}>
        <button type="button" className={styles.pdf} disabled={nonaktif||!!format} onClick={()=>void unduh("pdf")} aria-label={"Unduh PDF "+laporan.judul}><Ikon nama="catatan" ukuran={17}/>{format==="pdf"?"Memproses…":"PDF"}</button>
        <button type="button" className={styles.csv} disabled={nonaktif||!!format} onClick={()=>void unduh("csv")} aria-label={"Unduh CSV "+laporan.judul}><Ikon nama="rekap" ukuran={17}/>{format==="csv"?"Memproses…":"CSV"}</button>
      </div>
    </div>
    {pesan&&<p className={galat?styles.error:styles.status} role={galat?"alert":"status"}>{pesan}</p>}
  </div>;
}
