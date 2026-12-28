/* Real Auth/PostgREST load companion. Only called by qa-staging-local.cjs
 * after its fresh stack, loopback/CLI, empty Auth and sample data checks.
 * No URLs or credentials accepted from CLI/env. Not run against hosted.
 * Docker/CLI needed; PGlite companion is supabase/tests/p4-beban-lokal.mjs.
 */
const assert = require("node:assert/strict");
const {randomBytes,randomUUID}=require("node:crypto");
const {performance}=require("node:perf_hooks");
const tiers=[10,25,50,100];
const roles=["admin","wali","pengajar_hifzh","pengajar_diniyyah","pengajar_ekstrakurikuler","musyrif","rangkap","wali","pengajar_hifzh","wali"];
const ok=(result, label)=>{
  if(result.error)throw Error(label+" gagal ("+(result.error.code||result.error.status||"error")+")");
  return result.data;
};
const denied=(result,label)=>assert.equal(result.error?.code,"42501",label);
async function run({client,admin}){
  const classes=ok(await admin.from("kelas").select("id,tingkat").order("tingkat"),"kelas");assert.equal(classes.length,3);
  const original=ok(await admin.from("santri").select("id,kelas_id"),"fixture");
  const actors=[], students=[...original];
  for(let i=0;i<100;i++){
    const role=roles[i%10], klass=classes[i%3].id, other=classes[(i+1)%3].id, primary=role==="rangkap"?"pengajar_hifzh":role;
    const email="p4-"+randomUUID()+"@example.test",password="Qa!9"+randomBytes(18).toString("hex");
    const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{profil_dikelola_admin:true},user_metadata:{nama:"P4 Fiksi"}}),"buat akun dummy");
    ok(await admin.from("profiles").insert({id:user.id,nama:"P4 Fiksi "+i,peran:primary,peran_tambahan:role==="rangkap"?["pengajar_diniyyah","wali"]:[]}),"buat profil");
    const makeStudent=async(suffix,k)=>{
      const s=ok(await admin.from("santri").insert({nama:"P4 Fiksi "+i+" "+suffix,nama_ayah_wali:"P4 Wali Fiksi",kelas_id:k,nis:"P4-DUMMY-"+randomUUID(),status_aktif:true}).select("id,kelas_id").single(),"santri dummy");
      students.push(s);return s.id;
    };
    const target=await makeStudent("target",klass);
    let child=null;
    if(role==="wali"||role==="rangkap"){
      child=role==="wali"?target:await makeStudent("anak",klass);
      ok(await admin.from("wali_santri").insert({profile_id:user.id,santri_id:child}),"tautan wali");
    }
    if(primary.startsWith("pengajar_")||primary==="musyrif"){
      const links=[{profile_id:user.id,peran:primary,kelas_id:klass}];
      if(role==="rangkap")links.push({profile_id:user.id,peran:"pengajar_diniyyah",kelas_id:other});
      ok(await admin.from("pengajar_kelas").insert(links),"tautan pengajar");
    }
    actors.push({id:user.id,email,password,target,child,role,primary,klass,other});
  }
  console.log("Fixture lokal: 100 akun dan "+students.length+" santri dummy (termasuk seed)");
  const attendance=(a,tanggal,jenis,status,student=a.target)=>({santri_id:student,tanggal,sesi_jenis:jenis,jadwal_id:null,status,pengisi_id:a.id});
  const insertAttendance=(db,row)=>db.from("kehadiran").upsert(row,{onConflict:"santri_id,tanggal,sesi_jenis,jadwal_id",ignoreDuplicates:true}).select("id,status");
  const allowed=a=>students.filter(s=>a.role==="admin"||s.id===a.child||(a.role!=="wali"&&(s.kelas_id===a.klass||(a.role==="rangkap"&&s.kelas_id===a.other)))).map(s=>s.id).sort();
  const kind=a=>a.primary==="pengajar_diniyyah"?"diniyyah":a.primary==="pengajar_ekstrakurikuler"?"ekstrakurikuler":"hifzh";
  async function exercise(a,n){
    const start=performance.now(),db=client(),date="1908-01-"+String(tiers.indexOf(n)+1).padStart(2,"0");
    const login=ok(await db.auth.signInWithPassword({email:a.email,password:a.password}),"login");
    assert.equal(login.user.id,a.id);
    try{
      const p=ok(await db.from("profiles").select("id,peran,peran_tambahan").eq("id",a.id).single(),"profil");
      assert.equal(p.id,a.id);assert.equal(p.peran,a.primary);
      assert.deepEqual(ok(await db.from("santri").select("id"),"santri").map(x=>x.id).sort(),allowed(a),"isolasi santri");
      // Each role performs its actual permitted workload.
      if(a.role==="wali"||a.role==="musyrif"){
        if(a.role==="musyrif")ok(await db.from("catatan_musyrif").insert({santri_id:a.target,pelapor_id:a.id,pelapor_nama:"P4 Fiksi",kategori:"adab",isi:"P4 Fiksi",tanggal:date}),"catatan");
        denied(await insertAttendance(db,attendance(a,date,"hifzh","hadir")),"bukan pengajar tidak boleh tulis kehadiran");
      }else if(a.role!=="admin"){
        const j=kind(a),row=attendance(a,date,j,"telat");
        assert.equal(ok(await insertAttendance(db,row),"kehadiran").length,1);
        assert.equal(ok(await insertAttendance(db,{...row,status:"alpa"}),"retry").length,0);
        const foreign=students.find(s=>s.kelas_id!==a.klass).id;
        denied(await insertAttendance(db,{...row,santri_id:foreign}),"kelas di luar modul");
        if(a.role==="rangkap")denied(await insertAttendance(db,{...row,santri_id:a.child}),"anak sendiri");
        if(j==="hifzh"){
          const set={id:randomUUID(),santri_id:a.target,tanggal_masehi:date,tanggal_hijriah:"P4 Fiksi",jenis:"BR",halaman:1,surat:"Al-Fatihah",ayat_dari:1,ayat_sampai:7,penyimak_id:a.id};
          ok(await db.from("hifzh_setoran").insert(set),"setoran");
          const duplicate=await db.from("hifzh_setoran").insert(set);assert.equal(duplicate.error?.code,"23505");
          const stored=ok(await db.from("hifzh_setoran").select("id,halaman,penyimak_id").eq("id",set.id).single(),"cek ulang setoran");
          assert.equal(stored.halaman,1);assert.equal(stored.penyimak_id,a.id);
        }
        const stored=ok(await db.from("kehadiran").select("status").eq("santri_id",a.target).eq("tanggal",date).eq("sesi_jenis",j).is("jadwal_id",null).single(),"cek ulang kehadiran");
        assert.equal(stored.status,"telat");
      }else{
        ok(await db.from("kehadiran").select("id").limit(10),"baca admin");
      }
      return {ms:performance.now()-start};
    }finally{ok(await db.auth.signOut({scope:"local"}),"logout");}
  }
  let failures=0;
  for(const n of tiers){
    const start=performance.now();
    const batch=await Promise.allSettled(actors.slice(0,n).map(a=>exercise(a,n)));
    const good=batch.filter(b=>b.status==="fulfilled").map(x=>x.value.ms).sort((a,b)=>a-b);
    const bad=batch.length-good.length;failures+=bad;
    const p=q=>good.length?Math.round(good[Math.ceil(good.length*q)-1]):null;
    console.log(JSON.stringify({accounts:n,passed:good.length,failed:bad,p50_ms:p(.5),p95_ms:p(.95),elapsed_ms:Math.round(performance.now()-start)}));
    if(bad){
      // Do not log credentials or complete HTTP/SDK errors.
      console.error("Alur gagal; evaluasi stage Auth rate limit/latensi/RLS sebelum meningkatkan beban.");
      break;
    }
  }
  assert.equal(failures,0,"Staging load gate failed");
}
module.exports={run};
if(require.main===module){console.error("Gunakan qa:staging -- --load <folder QA baru>; tidak dapat dijalankan langsung.");process.exitCode=1;}
