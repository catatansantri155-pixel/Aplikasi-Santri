import assert from "node:assert/strict";
import { denganBatasWaktu, fetchTerbatas } from "../src/lib/jaringan";
import { periksaProfilLogin } from "../src/lib/sesi";
import { saringanKelasModulSaya } from "../src/lib/data/santri";
import { simpanSetoran, ambilDaftarSantri } from "../src/lib/data/hifzh";
import type { SetoranBaru } from "../src/lib/data/hifzh";

async function main() {
  let cek = 0;
  const lulus = (label:string) => { cek++; console.log("PASS P3:",label); };
  assert.equal(await denganBatasWaktu(Promise.resolve(7), 50), 7);
  await assert.rejects(() => denganBatasWaktu(new Promise(() => {}), 10), /terlalu lama/);
  lulus("Promise tertunda berakhir dengan pesan gagal");
  let sinyal: AbortSignal | null = null;
  let panggilan = 0;
  const kirim: typeof fetch = async (_input, init) => {
    panggilan++;
    sinyal = init?.signal ?? null;
    return await new Promise<Response>((_resolve, reject) => {
      if (init?.signal?.aborted) reject(init.signal.reason);
      else init?.signal?.addEventListener("abort", () => reject(init.signal!.reason), {once:true});
    });
  };
  await assert.rejects(() => denganBatasWaktu(fetchTerbatas("https://fixture.invalid", {method:"POST"}, 15, kirim), 150));
  assert.ok((sinyal as AbortSignal | null)?.aborted);
  assert.equal(panggilan, 1);
  lulus("Timeout mutasi membatalkan fetch tanpa pengulangan");
  const abort = new AbortController();
  const pending = fetchTerbatas("https://fixture.invalid", {signal:abort.signal}, 1000, kirim);
  abort.abort();
  await assert.rejects(() => pending);
  lulus("Pembatalan oleh pemanggil tetap dihormati");

  let id = "akun-a", token = "token-a", sessionAda = true, peran = "pengajar_hifzh";
  let mode = "", authCalls = 0, profilCalls = 0, tahan: Promise<void> | null = null;
  let baris: Record<string, unknown> | null = null, insertCalls=0;
  let scopeRows = ["kelas-1"], santriReads = 0, scopeFilter: string[] | undefined;
  const client = {
    auth: {
      getSession: async () => ({data:{session:sessionAda ? {user:{id},access_token:token} : null},error:null}),
      getUser: async (jwt?:string) => {
        authCalls++;
        if(jwt && jwt !== token) return {data:{user:null},error:{status:401}};
        return mode==="auth-gagal" ? {data:{user:null},error:{status:503}} :
          {data:{user:{id,email:"dummy@invalid.test"}},error:null};
      },
    },
    from(table:string) {
      if(table==="profiles") return {
        select(){return this;}, eq(){return this;},
        maybeSingle: async () => {
          profilCalls++;
          const data = {id,nama:"Fulan Fiksi",peran,peran_tambahan:[]};
          if(tahan) await tahan;
          if(mode==="profil-gagal") return {data:null,error:{code:"",message:"offline"}};
          return {data:mode==="profil-kosong"?null:data,error:null};
        },
      };
      if(table==="wali_santri") return { select(){return this;}, eq:async()=>({data:[],error:null}) };
      if(table==="pengajar_kelas") return {
        select(){return this;}, eq(){return this;},
        in: async () => mode === "scope-missing"
          ? { data:null, error:{code:"PGRST205"} }
          : mode === "scope-offline"
            ? {data:null,error:{code:"503"}}
            : {data:scopeRows.map(kelas_id=>({kelas_id})),error:null},
      };
      if(table==="santri") {
        santriReads++;
        return {select(){return this;},eq(){return this;},order(){return this;},
          in(_column:string, values:string[]){scopeFilter=values; return this;},
          range:async()=>({data:[{id:"p1",nama:"Fiksi 1",kelas_id:"kelas-1",kelas:{tingkat:1}},
                                 {id:"p2",nama:"Fiksi 2",kelas_id:"kelas-2",kelas:{tingkat:2}}],error:null,count:2})};
      }
      if(table==="hifzh_setoran") return {
        insert: async (payload: Record<string, unknown>) => {
          insertCalls++;
          if(baris?.id===payload.id) return {error:{code:"23505"}};
          baris=payload;
          return {error:{code:"",message:"response lost after commit"}};
        },
        select(){return this;},eq(){return this;},
        maybeSingle:async()=>({data:baris,error:null}),
      };
      throw Error("Tabel tidak diharapkan: "+table);
    },
  };
  Object.assign(globalThis,{__p3Client:client});
  sessionAda=false;
  assert.equal((await periksaProfilLogin()).status,"belum_masuk");
  assert.equal(authCalls,0);
  sessionAda=true; mode="auth-gagal";
  assert.equal((await periksaProfilLogin()).status,"gagal");
  mode="profil-gagal";
  assert.equal((await periksaProfilLogin()).status,"gagal");
  mode="profil-kosong";
  assert.equal((await periksaProfilLogin()).status,"belum_profil");
  lulus("Tanpa sesi, layanan Auth gagal, profil gagal, dan profil kosong dibedakan");

  mode="";
  let lepas!:()=>void;
  tahan=new Promise<void>(r=>lepas=r);
  authCalls=0; profilCalls=0;
  const batch=Array.from({length:25},()=>periksaProfilLogin());
  await new Promise(r=>setTimeout(r,10));
  assert.equal(authCalls,1);
  assert.equal(profilCalls,1);
  lepas();
  const hasil=await Promise.all(batch);
  assert.ok(hasil.every(r=>r.status==="siap" && r.profil.id==="akun-a"));
  tahan=null;
  lulus("25 pemeriksa serentak untuk token sama berbagi 1 permintaan Auth & profil");
  peran="pengajar_diniyyah";
  const rev=await periksaProfilLogin();
  assert.equal(rev.profil?.peran,"pengajar_diniyyah");
  lulus("Peran dibaca ulang setelah permintaan selesai, tanpa cache basi");

  tahan=new Promise<void>(r=>lepas=r);
  const lama=periksaProfilLogin();
  await new Promise(r=>setTimeout(r,10));
  id="akun-b";token="token-b";lepas();
  assert.equal((await lama).status,"gagal");
  tahan=null;
  assert.equal((await periksaProfilLogin()).profil?.id,"akun-b");
  lulus("Respons akun lama ditolak setelah sesi berubah");

  const input: SetoranBaru = {santriId:"santri-1",tanggalMasehi:"2026-12-01",tanggalHijriah:"Fiksi",jenis:"BR",halaman:1,surat:"Al-Fatihah",ayatDari:1,ayatSampai:7,rg:0,kk:0,kb:0,catatanRincian:null,tugasBerikutnya:null};
  const uuid="e0000000-0000-4000-8000-000000000001";
  await assert.rejects(()=>simpanSetoran(input,uuid),/belum terkonfirmasi/);
  const tersimpan=await simpanSetoran(input,uuid);
  assert.equal(tersimpan.idSetoran,uuid);
  assert.equal(tersimpan.tersimpanKeDatabase,true);
  assert.equal(insertCalls,2);
  assert.equal((baris as Record<string, unknown> | null)?.id,uuid);
  await assert.rejects(()=>simpanSetoran({...input,halaman:2},uuid),/belum dapat dikonfirmasi/);
  assert.equal((baris as Record<string, unknown> | null)?.halaman,1);
  lulus("Respons simpan hilang: retry UUID yang sama tidak menduplikasi atau menimpa setoran");
  peran="pengajar_hifzh";
  for (const galat of ["auth-gagal","profil-gagal","profil-kosong","scope-missing","scope-offline"]) {
    mode=galat;
    await assert.rejects(()=>saringanKelasModulSaya("pengajar_hifzh"));
    await assert.rejects(()=>ambilDaftarSantri(), /Data Hifzh belum dapat dimuat/);
    assert.equal(santriReads,0, "Jangan baca daftar saat cakupan akses belum terverifikasi");
  }
  mode="";
  scopeRows=[];
  assert.deepEqual(await saringanKelasModulSaya("pengajar_hifzh"),new Set());
  assert.deepEqual((await ambilDaftarSantri()).data,[]);
  assert.equal(santriReads,0);
  scopeRows=["kelas-1"];
  assert.deepEqual((await ambilDaftarSantri()).data.map(x=>x.id),["p1"]);
  assert.deepEqual(scopeFilter,["kelas-1"]);
  peran="admin";
  assert.equal(await saringanKelasModulSaya("pengajar_hifzh"),null);
  console.log("PASS P5: Auth/profil/tautan gagal (termasuk migrasi belum ada) ditolak; tanpa kelas kosong; filter query dan hasil; admin tetap dapat membaca.");
  console.log("TOTAL",cek,"pemeriksaan P3 dan regresi cakupan kelas P5 lulus");
}
main().catch(e=>{console.error(e);process.exitCode=1});
