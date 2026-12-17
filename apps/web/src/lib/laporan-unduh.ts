/** Explicit report rows; never serialize raw database objects or hidden form state. */
export type SelLaporan = string | number | null | undefined;
export interface BagianLaporan {
  judul: string;
  kolom: string[];
  baris: SelLaporan[][];
  santriIds?: string[];
}
export interface DokumenLaporan {
  judul: string;
  cakupan: string;
  bagian: BagianLaporan[];
  contoh?: boolean;
  catatan?: string;
}
export function bagian(judul: string, kolom: string[], baris: SelLaporan[][]): BagianLaporan {
  return { judul, kolom, baris };
}
export function teksSel(v: SelLaporan) { return v == null || v === "" ? "—" : String(v); }
export function waktuLaporan(d = new Date()) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle:"long", timeStyle:"short", timeZone:"Asia/Jakarta" }).format(d) + " WIB";
}
export function namaFileLaporan(judul: string, ext: "csv" | "pdf", d = new Date()) {
  const slug = judul.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0,100);
  const tanggal = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Jakarta",dateStyle:"short"}).format(d);
  return (slug || "laporan-santri") + "-" + tanggal + "." + ext;
}
/** Keep CSV rectangular even for multiple sections; escape spreadsheet formulas. */
function csvCell(v: SelLaporan): string {
  let s = v == null ? "" : String(v);
  const awal=Array.from(s).find(ch=>ch.charCodeAt(0)>31&&ch.trim()!=="");
  if(typeof v!=="number"&&awal&&"=+@-".includes(awal))s="'"+s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function csvLaporan(d: DokumenLaporan, saat = new Date()): string {
  const kolom = [...new Set(d.bagian.flatMap(b => b.kolom))];
  const rows: SelLaporan[][] = [["Laporan","Cakupan","Sumber data","Dicetak","Catatan laporan","Bagian",...kolom]];
  for (const b of d.bagian) {
    const items = b.baris.length ? b.baris : [b.kolom.map(() => null)];
    for (const row of items) rows.push([d.judul,d.cakupan,d.contoh?"CONTOH FIKSI":"Data yang diizinkan",waktuLaporan(saat),d.catatan,b.judul,...kolom.map(k => row[b.kolom.indexOf(k)])]);
  }
  return "\uFEFF" + rows.map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
export function pilihanCakupan(bagian: BagianLaporan[]) {
  const kelas = new Set<string>(), santri = new Map<string,string>();
  for (const b of bagian) b.baris.forEach((row,i)=>{
    const k = row[b.kolom.indexOf("Kelas")], s = row[b.kolom.indexOf("Santri")], id=b.santriIds?.[i];
    if (typeof k === "string" && k && k!=="—") kelas.add(k);
    if (id&&typeof s === "string" && s) santri.set(id,s+(k?" · "+k:""));
  });
  return [...[...kelas].sort().map(n=>({nilai:"kelas:"+n,label:n})), ...[...santri].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,n])=>({nilai:"santri:"+id,label:"Santri: "+n}))];
}
export function saringLaporan(d: DokumenLaporan, cakupan: string): DokumenLaporan {
  if (!cakupan) return d;
  const i = cakupan.indexOf(":"), jenis = cakupan.slice(0,i), nilai = cakupan.slice(i+1);
  const label=pilihanCakupan(d.bagian).find(p=>p.nilai===cakupan)?.label;
  const hasil=d.bagian.filter(b=>jenis==="kelas"?b.kolom.includes("Kelas"):!!b.santriIds).map(b=>{
    const indexes=b.baris.map((_,i)=>i).filter(i=>jenis==="kelas"?b.baris[i][b.kolom.indexOf("Kelas")]===nilai:b.santriIds?.[i]===nilai);
    return {...b,baris:indexes.map(i=>b.baris[i]),santriIds:b.santriIds?indexes.map(i=>b.santriIds![i]):undefined};
  });
  return {...d,cakupan:d.cakupan+" · "+(label??"Cakupan terpilih"),bagian:hasil};
}
export function labelPeriodeLaporan(p: {mode:string;nilai:string}) { return p.mode === "semua" ? "Semua periode" : p.nilai || "Periode belum dipilih"; }
/** Read every page using the same RLS-backed list RPC. Never silently return a partial report. */
export async function seluruhHalaman<T extends {id:string}>(ambil:(hal:number)=>Promise<{jumlah:number;data:T[]}>, batas=5000):Promise<T[]> {
  const all: T[]=[]; const ids=new Set<string>(); let jumlah:number|undefined;
  for(let hal=0;hal<500;hal++){
    const p=await ambil(hal);
    if(jumlah===undefined) jumlah=p.jumlah;
    if(p.jumlah!==jumlah) throw Error("Data berubah saat laporan dibuat. Coba lagi.");
    if(jumlah>batas) throw Error("Laporan terlalu besar. Pilih periode atau santri yang lebih sempit.");
    for(const row of p.data){if(ids.has(row.id)) throw Error("Data berubah saat laporan dibuat. Coba lagi.");ids.add(row.id);all.push(row);}
    if(all.length===jumlah)return all;
    if(!p.data.length||all.length>jumlah)throw Error("Laporan belum lengkap. Coba lagi.");
  }
  throw Error("Jumlah halaman terlalu besar. Sempitkan filter laporan.");
}
export function simpanUnduhan(blob: Blob, nama: string) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url; a.download=nama; a.hidden=true;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
