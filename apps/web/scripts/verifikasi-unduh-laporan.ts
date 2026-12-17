import assert from "node:assert/strict";
import { bagian,csvLaporan,namaFileLaporan,saringLaporan,pilihanCakupan,seluruhHalaman } from "../src/lib/laporan-unduh";
async function main(){
 const rows={...bagian("Data",["Santri","Kelas","Nilai","Catatan"],[["Ali","Kelas 1",75,'=SUM(1,2)'],["Ali","Kelas 1",0,'\t@HYPERLINK("x")'],["Umar","Kelas 2",80,'Teks, "kutipan"\nbaris']]),santriIds:["a","b","c"]};
 const doc={judul:"Laporan",cakupan:"Pondok",contoh:true,bagian:[rows,bagian("Ringkasan",["Jumlah"],[[3]])]};
 const csv=csvLaporan(doc,new Date("2026-12-17T08:00:00Z"));
 assert.ok(csv.startsWith("\uFEFF"));assert.ok(csv.includes("CONTOH FIKSI"));assert.ok(csv.includes('"\'=SUM(1,2)"'));assert.ok(csv.includes('"\'\t@HYPERLINK(""x"")"'));assert.ok(csv.includes('"Teks, ""kutipan""\nbaris"'));
 assert.ok(csv.includes('"0"'));assert.ok(csv.includes('"Jumlah"'));
 const options=pilihanCakupan(doc.bagian);assert.equal(options.filter(o=>o.nilai.startsWith("santri:")).length,3);
 const one=saringLaporan(doc,"santri:b");assert.equal(one.bagian.length,1);assert.equal(one.bagian[0].baris.length,1);assert.equal(one.bagian[0].baris[0][2],0);
 assert.equal(saringLaporan(doc,"kelas:Kelas 1").bagian[0].baris.length,2);
 assert.equal(namaFileLaporan("Laporan Santri / Kelas 1","pdf",new Date("2026-12-17T08:00:00Z")),"laporan-santri-kelas-1-2026-12-17.pdf");
 const all=await seluruhHalaman(async i=>({jumlah:37,data:Array.from({length:i===0?20:17},(_,j)=>({id:String(20*i+j)}))}));assert.equal(all.length,37);
 await assert.rejects(()=>seluruhHalaman(async()=>({jumlah:2,data:[{id:"a"}]})),/berubah/);
 await assert.rejects(()=>seluruhHalaman(async()=>({jumlah:5001,data:[]})),/terlalu besar/);
 console.log("Lulus: CSV UTF-8, formula injection, escape multiline, cakupan ID santri, kelas, nama berkas dan pagination penuh tanpa duplikasi.");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
