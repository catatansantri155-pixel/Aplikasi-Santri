/**
 * P4 — disposable, loopback-only HTTP workload on the actual migrated PostgreSQL
 * schema (PGlite). Auth is a small local opaque-token simulator, NOT Supabase Auth
 * or PostgREST. The DB runs real RLS under SET LOCAL ROLE authenticated.
 * One embedded connection serializes transactions: this is correctness/load-smoke,
 * not a production throughput benchmark or multi-connection contention test.
 * No service keys, hosted URLs, real accounts, or network calls beyond loopback.
 */
import fs from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import { performance } from "node:perf_hooks";

const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const actors = [], pupils = [], sessions = new Map(), accounts = new Map();
const roles = ["admin", "wali", "pengajar_hifzh", "pengajar_diniyyah",
  "pengajar_ekstrakurikuler", "musyrif", "rangkap", "wali", "pengajar_hifzh", "wali"];
const tiers = [10, 25, 50, 100];
const date = n => "1907-01-" + String(tiers.indexOf(n) + 1).padStart(2, "0");
const TABLES = ["kehadiran","kehadiran_log_revisi","hifzh_setoran","diniyyah_nilai_harian",
  "ekstrakurikuler_nilai_harian","catatan_musyrif","santri","profiles","wali_santri","pengajar_kelas"];
const id = () => randomUUID();
const secret = () => randomBytes(32).toString("base64url");
const q = (sql, args = []) => db.query(sql,args);
const error = (status, message) => Object.assign(new Error(message), { status });
const check = (ok, message) => { if (!ok) throw error(400,message); };
let server, wave, totalRequests=0, peak=0, active=0, peakDb=0, activeDb=0, counts = {};
const results = [];
const sqlState = e => e?.code ?? e?.cause?.code;
function sameSecret(a,b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const aa=Buffer.from(a), bb=Buffer.from(b);
  return aa.length===bb.length && timingSafeEqual(aa,bb);
}
async function asUser(engine, actorId, fn) {
  // Always transaction-scoped; no identity leaks to the next request.
  activeDb++;peakDb=Math.max(peakDb,activeDb);
  try {
    return await engine.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [actorId]);
      await tx.exec("set local role authenticated");
      return fn(tx);
    });
  }finally{activeDb--;}
}
async function main() {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema public,auth,storage to anon,authenticated,service_role;
    alter default privileges in schema public grant select,insert,update,delete on tables to anon,authenticated,service_role;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
    grant all on storage.objects to authenticated;
  `);
  const dir = new URL("../migrations/",import.meta.url);
  // NO example seed migration. Generate our own synthetic data.
  const migrations=fs.readdirSync(dir).filter(f=>f.endsWith(".sql")&&!f.startsWith("0004_")).sort();
  for (const f of migrations) {
    try { await db.exec(fs.readFileSync(new URL(f,dir),"utf8")); }
    catch(e) { throw new Error("Migration "+f+": "+e.message,{cause:e}); }
  }
  console.log("PASS migrations (no example seed):",migrations.length);
  // Worker does not run. Disable all messaging in the fixture.
  await db.exec("update public.pengaturan_whatsapp set aktif=false where id");
  const classes=[];
  for(let i=1;i<=3;i++) classes.push((await q("insert into public.kelas(tingkat,nama) values($1,$2) returning id",[i,"P4 Kelas "+i])).rows[0].id);
  for(let i=0;i<100;i++) {
    const role=roles[i%roles.length], kelas=i%3, other=(kelas+1)%3;
    const actor={id:id(),role,kelas,other, email:"p4-"+i+"@invalid.test",password:secret(), target:id(), child:null, otherTarget:null, adminRecords:{}};
    actors.push(actor); accounts.set(actor.email,actor);
    const primary=role==="rangkap"?"pengajar_hifzh":role, additional=role==="rangkap"?["pengajar_diniyyah","wali"]:[];
    await q("insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values($1,$2,now(),'{\"profil_dikelola_admin\":true}')",[actor.id,actor.email]);
    await q("insert into profiles(id,nama,peran,peran_tambahan) values($1,$2,$3,$4::public.peran[])",[actor.id,"P4 Akun Fiksi "+i,primary,"{"+additional.join(",")+"}"]);
    await q("insert into santri(id,nama,nama_ayah_wali,kelas_id) values($1,$2,'P4 Wali Fiksi',$3)",[actor.target,"P4 Santri Fiksi "+i,classes[kelas]]);
    pupils.push({id:actor.target,kelas});
    if (role==="wali" || role==="rangkap") {
      if(role==="wali") actor.child=actor.target;
      else {
        actor.child=id();
        // Own child in the linked Hifzh class: RLS must still forbid teaching writes.
        await q("insert into santri(id,nama,nama_ayah_wali,kelas_id) values($1,$2,'P4 Wali Fiksi',$3)",[actor.child,"P4 Anak Fiksi "+i,classes[kelas]]);
        pupils.push({id:actor.child,kelas});
      }
      await q("insert into wali_santri(profile_id,santri_id) values($1,$2)",[actor.id,actor.child]);
    }
    if (role!=="admin" && role!=="wali") {
      await q("insert into pengajar_kelas(profile_id,peran,kelas_id) values($1,$2,$3)",[actor.id,primary,classes[kelas]]);
      if(role==="rangkap") {
        await q("insert into pengajar_kelas(profile_id,peran,kelas_id) values($1,'pengajar_diniyyah',$2)",[actor.id,classes[other]]);
        actor.otherTarget=id();
        await q("insert into santri(id,nama,nama_ayah_wali,kelas_id) values($1,$2,'P4 Wali Fiksi',$3)",[actor.otherTarget,"P4 Rangkap Diniyyah "+i,classes[other]]);
        pupils.push({id:actor.otherTarget,kelas:other});
      }
    }
    if(role==="admin") for(const n of tiers) {
      actor.adminRecords[n]=(await q("insert into kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id) values($1,$2,'diniyyah','telat',$3) returning id",[actor.target,date(n),actor.id])).rows[0].id;
    }
  }
  const slot = {};
  for(const [idx,kelas] of classes.entries()) for(const jenis of ["hifzh","diniyyah","ekstrakurikuler"]) {
    slot[idx+":"+jenis]=(await q("insert into jadwal_sesi(jenis,hari,jam_label,mapel,aktif,kelas_id) values($1,1,'P4 Fiksi','P4 Mapel',true,$2) returning id",[jenis,kelas])).rows[0].id;
  }
  const findPupil=pid=>pupils.find(p=>p.id===pid);
  const attendance=async(tx,body)=>{
    const {target,tanggal,jenis,status,jadwal}=body;
    return (await tx.query(`insert into kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id,mapel)
        values($1,$2,$3,$4,$5,auth.uid(),'P4 Mapel')
        on conflict(santri_id,tanggal,sesi_jenis,jadwal_id) do nothing returning id,status`,[target,tanggal,jenis,jadwal??null,status])).rows;
  };
  const setoran=async(tx,body)=>{
    // Exact INSERT as in P3: conflicting UUID -> read the saved payload,
    // NOT an UPDATE. Validation by actual RLS + PK.
    return (await tx.query(`insert into hifzh_setoran(id,santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)
      values($1,$2,$3,'P4 Fiksi','BR',$4,'Al-Fatihah',1,7,auth.uid()) returning id,halaman,penyimak_id,santri_id`,
      [body.id,body.target,body.tanggal,body.halaman])).rows[0];
  };
  async function body(req) {
    let raw="";
    for await(const chunk of req){raw+=chunk; if(raw.length>4096)throw error(413,"Too large");}
    try{return raw?JSON.parse(raw):{};}catch{throw error(400,"Invalid JSON");}
  }
  // Fixed local-only RPC/REST subset. No arbitrary query/table or caller-chosen identity.
  server=http.createServer(async (req,res)=>{
    active++;peak=Math.max(peak,active);totalRequests++;
    const send=(status,data)=>{
      counts[status]=(counts[status]||0)+1;
      res.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});
      res.end(JSON.stringify(data));
    };
    try {
      const path=req.url, method=req.method;
      if(method==="POST"&&path==="/login"){
        const b=await body(req), actor=accounts.get(b.email);
        if(!actor||!sameSecret(actor.password,b.password))throw error(401,"Invalid login");
        const token=secret();sessions.set(token,actor.id);
        return send(200,{token});
      }
      const token=req.headers.authorization?.replace(/^Bearer /,"");
      const actorId=sessions.get(token);
      if(!actorId)throw error(401,"Invalid session");
      if(method==="POST"&&path==="/logout"){sessions.delete(token);return send(200,{ok:true});}
      if(method==="GET"&&path==="/profile"){
        // Synchronize the first authenticated DB request: all n sessions
        // must be in flight before the batch enters the embedded DB queue.
        if(wave){
          wave.waiting.add(actorId);
          if(wave.waiting.size===wave.need){clearTimeout(wave.timer);wave.release();}
          await wave.promise;
        }
        return send(200,await asUser(db,actorId,async tx=>(await tx.query("select id,peran,peran_tambahan from profiles where id=auth.uid()")).rows[0]));
      }
      if(method==="GET"&&path==="/santri")return send(200,await asUser(db,actorId,async tx=>(await tx.query("select id,kelas_id from santri order by id")).rows));
      if(method==="GET"&&path==="/kehadiran")return send(200,await asUser(db,actorId,async tx=>(await tx.query("select id,santri_id,status,sesi_jenis,pengisi_id from kehadiran order by id")).rows));
      if(method==="POST"&&path==="/kehadiran"){
        const b=await body(req);check(findPupil(b.target)&&/^1907-01-\d\d$/.test(b.tanggal),"Invalid fixture");
        const rows=await asUser(db,actorId,tx=>attendance(tx,b));
        return send(rows.length?201:200,{inserted:rows.length,rows});
      }
      if(method==="POST"&&path==="/setoran"){
        const b=await body(req);check(findPupil(b.target)&&/^1907-01-\d\d$/.test(b.tanggal),"Invalid fixture");
        try {
          const row=await asUser(db,actorId,tx=>setoran(tx,b));
          return send(201,{row});
        } catch(e) {
          if(sqlState(e)!=="23505")throw e;
          const row=await asUser(db,actorId,async tx=>(await tx.query("select id,halaman,penyimak_id,santri_id,tanggal_masehi::text as tanggal,jenis,surat,ayat_dari,ayat_sampai from hifzh_setoran where id=$1",[b.id])).rows[0]);
          if(row&&row.penyimak_id===actorId&&row.santri_id===b.target&&row.tanggal===b.tanggal&&row.halaman===b.halaman&&row.jenis==="BR"&&row.surat==="Al-Fatihah"&&row.ayat_dari===1&&row.ayat_sampai===7)
            return send(200,{row,duplicate:true});
          throw error(409,"Conflicting UUID");
        }
      }
      if(method==="POST"&&path==="/nilai"){
        const b=await body(req);check(findPupil(b.target)&&/^1907-01-\d\d$/.test(b.tanggal),"Invalid fixture");
        const stmt=b.jenis==="diniyyah"?
          "insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id) values($1,$2,'P4 Mapel',88,auth.uid()) returning id":
          b.jenis==="ekstrakurikuler"?
          "insert into ekstrakurikuler_nilai_harian(santri_id,tanggal,kegiatan,nilai,pengisi_id) values($1,$2,'P4 Mapel',88,auth.uid()) returning id":null;
        check(stmt,"Invalid module");
        return send(201,await asUser(db,actorId,async tx=>(await tx.query(stmt,[b.target,b.tanggal])).rows[0]));
      }
      if(method==="POST"&&path==="/catatan"){
        const b=await body(req);check(findPupil(b.target)&&/^1907-01-\d\d$/.test(b.tanggal),"Invalid fixture");
        return send(201,await asUser(db,actorId,async tx=>(await tx.query("insert into catatan_musyrif(santri_id,pelapor_id,pelapor_nama,kategori,isi,tanggal) values($1,auth.uid(),'P4 Fiksi','adab','P4 Fiksi',$2) returning id",[b.target,b.tanggal])).rows[0]));
      }
      if(method==="POST"&&path==="/revisi"){
        const b=await body(req);
        return send(200,await asUser(db,actorId,async tx=>(await tx.query("select * from revisi_kehadiran($1,'sakit','P4 alasan fiksi')",[b.id])).rows[0]));
      }
      throw error(404,"Unknown test route");
    }catch(e){
      const code=sqlState(e);
      const status=e.status??(code==="42501"?403:code==="23505"?409:code==="23514"||code==="22P02"||code==="P0001"?400:500);
      if(status===500)console.error("Unexpected local error",code,e.message);
      send(status,{error:status===500?"Unexpected local error":e.message,code});
    }finally{active--;}
  });
  // Embedded SQL serializes each cohort; keep local HTTP connections alive
  // longer than a queued batch so idle socket expiry cannot masquerade as a DB failure.
  server.keepAliveTimeout=70_000;
  server.headersTimeout=75_000;
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  const base="http://127.0.0.1:"+server.address().port;
  async function request(path,{method="GET",token,b,expect=200}={}){
    const res=await fetch(base+path,{method,headers:{...(token?{authorization:"Bearer "+token}:{}),...(b?{"content-type":"application/json"}:{})},...(b?{body:JSON.stringify(b)}:{}),signal:AbortSignal.timeout(60_000),redirect:"error"});
    const data=await res.json();
    assert.equal(res.status,expect,path+": "+JSON.stringify(data).slice(0,240));
    return data;
  }
  const login=async a=>(await request("/login",{method:"POST",b:{email:a.email,password:a.password}})).token;
  const post=(path,token,b,expect)=>request(path,{method:"POST",token,b,expect});
  await request("/santri",{expect:401});
  await request("/login",{method:"POST",b:{email:actors[0].email,password:"wrong"},expect:401});
  await request("/santri",{token:secret(),expect:401});
  console.log("PASS missing, invalid session and invalid password denied");

  const scope=a=>pupils.filter(p=>a.role==="admin"||a.child===p.id||
    (a.role!=="wali"&&(p.kelas===a.kelas||(a.role==="rangkap"&&p.kelas===a.other)))).map(p=>p.id).sort();
  const jenis=a=>a.role==="pengajar_ekstrakurikuler"?"ekstrakurikuler":a.role==="pengajar_diniyyah"?"diniyyah":"hifzh";
  async function workload(a,n){
    const start=performance.now(), token=await login(a), tanggal=date(n);
    const p=await request("/profile",{token});
    assert.equal(p.id,a.id);assert.equal(p.peran,a.role==="rangkap"?"pengajar_hifzh":a.role);
    const mine=await request("/santri",{token});
    assert.deepEqual(mine.map(x=>x.id).sort(),scope(a),"exact student scope");
    const records=await request("/kehadiran",{token});
    // Verify module- and child-specific boundaries for ALL rows returned.
    for(const r of records){
      assert.ok(scope(a).includes(r.santri_id),"attendance outside student scope");
      if(a.role==="admin"||r.santri_id===a.child)continue;
      const k=findPupil(r.santri_id).kelas;
      const allowed=a.role==="rangkap"?(k===a.kelas&&r.sesi_jenis==="hifzh")||(k===a.other&&r.sesi_jenis==="diniyyah"):
        ["pengajar_hifzh","pengajar_diniyyah","pengajar_ekstrakurikuler"].includes(a.role)&&k===a.kelas&&r.sesi_jenis===jenis(a);
      assert.ok(allowed,"attendance outside module scope");
    }
    if(a.role==="admin"){
      const row=records.find(r=>r.id===a.adminRecords[n]&&r.status==="telat");
      assert.ok(row);
      const log=await post("/revisi",token,{id:row.id},200);
      assert.equal(log.status_lama,"telat");assert.equal(log.status_baru,"sakit");assert.equal(log.diubah_oleh,a.id);
    }else if(a.role==="wali"){
      await post("/kehadiran",token,{target:a.target,tanggal,jenis:"hifzh",status:"hadir"},403);
    }else if(a.role==="musyrif"){
      await post("/catatan",token,{target:a.target,tanggal},201);
      await post("/kehadiran",token,{target:a.target,tanggal,jenis:"hifzh",status:"hadir"},403);
    }else{
      const j=jenis(a), b={target:a.target,tanggal,jenis:j,jadwal:slot[a.kelas+":"+j],status:"telat"};
      assert.equal((await post("/kehadiran",token,b,201)).inserted,1);
      assert.equal((await post("/kehadiran",token,{...b,status:"alpa"},200)).inserted,0);
      const foreign=pupils.find(x=>x.kelas!==a.kelas).id;
      await post("/kehadiran",token,{...b,target:foreign,jadwal:null},403);
      if(j==="hifzh"){
        const h={id:id(),target:a.target,tanggal,halaman:1};
        await post("/setoran",token,h,201);
        assert.equal((await post("/setoran",token,h,200)).duplicate,true);
        await post("/setoran",token,{...h,halaman:2},409);
        if(a.role==="rangkap"){
          await post("/kehadiran",token,{...b,target:a.child},403);
          await post("/nilai",token,{target:a.otherTarget,tanggal,jenis:"diniyyah"},201);
        }
      }else await post("/nilai",token,{target:a.target,tanggal,jenis:j},201);
    }
    await post("/logout",token,{},200);
    await request("/santri",{token,expect:401});
    return {ms:performance.now()-start,role:a.role};
  }
  for(const n of tiers){
    const start=performance.now(), before={...counts};peak=0;peakDb=0;
    let release, reject;
    const promise=new Promise((yes,no)=>{release=yes;reject=no;});
    const timer=setTimeout(()=>reject(Error("Cohort failed to reach profile barrier")),20_000);
    wave={need:n,waiting:new Set(),promise,release,timer};
    const batch=await Promise.allSettled(actors.slice(0,n).map(a=>workload(a,n)));
    clearTimeout(timer);wave=undefined;
    const failures=batch.filter(x=>x.status==="rejected");
    if(failures.length)for(const e of failures.slice(0,3))console.error(e.reason);
    const good=batch.filter(x=>x.status==="fulfilled").map(x=>x.value.ms).sort((a,b)=>a-b);
    const delta=Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v-(before[k]??0)]).filter(([,v])=>v));
    const p=q=>Math.round(good[Math.ceil(good.length*q)-1]??0);
    const report={users:n,passed:good.length,failed:failures.length,p50_ms:p(.5),p95_ms:p(.95),max_ms:p(1),elapsed_ms:Math.round(performance.now()-start),peak_requests:peak,peak_db_queued:peakDb,http_status_counts:delta};
    results.push(report);console.log(JSON.stringify(report));
    assert.equal(failures.length,0,"workload failure");
    assert.equal(sessions.size,0,"no session left active");
    assert.ok(peak>=n&&peakDb>=n,"cohort really reached concurrent HTTP / queued DB requests");
  }
  // Two independent authorised teachers attempt the same attendance slot.
  const a=actors.find(x=>x.role==="pengajar_diniyyah"), b=actors.find(x=>x!==a&&x.role===a.role&&x.kelas===a.kelas);
  const [t1,t2]=await Promise.all([login(a),login(b)]);
  const clash={target:a.target,tanggal:"1907-01-20",jenis:"diniyyah",jadwal:slot[a.kelas+":diniyyah"]};
  // Check both response statuses without assuming which writer wins.
  const collision=await Promise.all([["telat",t1],["alpa",t2]].map(async ([status,token])=>{
    const res=await fetch(base+"/kehadiran",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({...clash,status}),signal:AbortSignal.timeout(60_000)});
    return {status:res.status,chosen:status,data:await res.json()};
  }));
  assert.deepEqual(collision.map(x=>x.status).sort(),[200,201]);
  const saved=(await q("select status,pengisi_id from kehadiran where santri_id=$1 and tanggal=$2 and jadwal_id=$3",[clash.target,clash.tanggal,clash.jadwal])).rows;
  assert.equal(saved.length,1);assert.equal(saved[0].status,collision.find(x=>x.status===201).chosen);
  await Promise.all([post("/logout",t1,{},200),post("/logout",t2,{},200)]);
  console.log("PASS same-slot competing writes: one insert, one conflict, winner intact");

  // Verify persisted records, not just successful HTTP replies.
  const actual=(await q(`select
    (select count(*)::int from kehadiran) attendance,
    (select count(*)::int from kehadiran_log_revisi) revisions,
    (select count(*)::int from hifzh_setoran) setoran,
    (select count(*)::int from diniyyah_nilai_harian) diniyyah,
    (select count(*)::int from ekstrakurikuler_nilai_harian) ekstra,
    (select count(*)::int from catatan_musyrif) catatan,
    (select count(*)::int from kehadiran where status='alpa' and tanggal<'1907-01-20') overwritten`)).rows[0];
  const expected={attendance:40+1,revisions:0,setoran:0,diniyyah:0,ekstra:0,catatan:0,overwritten:0};
  for(const n of tiers)for(const a of actors.slice(0,n)){
    if(a.role==="admin")expected.revisions++;
    else if(a.role==="musyrif")expected.catatan++;
    else if(a.role!=="wali"){
      expected.attendance++;
      if(jenis(a)==="hifzh")expected.setoran++;
      if(jenis(a)==="diniyyah"||a.role==="rangkap")expected.diniyyah++;
      if(jenis(a)==="ekstrakurikuler")expected.ekstra++;
    }
  }
  assert.deepEqual(actual,expected);
  console.log("PASS persisted records exact, no overwrite or lost/duplicate rows",JSON.stringify(actual));

  // Revoke a teacher's role while an opaque session is still active.
  const teacher=actors.find(x=>x.role==="pengajar_hifzh"), staleToken=await login(teacher);
  await asUser(db,actors[0].id,tx=>tx.query("update profiles set peran='wali' where id=$1",[teacher.id]));
  assert.equal((await request("/santri",{token:staleToken})).length,0);
  await post("/kehadiran",staleToken,{target:teacher.target,tanggal:"1907-01-21",jenis:"hifzh",status:"hadir"},403);
  await post("/logout",staleToken,{},200);
  console.log("PASS revoked role denies stale linked class and writes");

  // Physical backup into a fresh local engine; compare all exercised tables,
  // including ACL semantics. No external backup file or real user data.
  const checksums=async engine=>{
    const obj={};for(const table of TABLES){
      obj[table]=(await engine.query("select count(*)::int n,md5(coalesce(string_agg(row_to_json(t)::text,'' order by row_to_json(t)::text),'')) hash from "+table+" t")).rows[0];
    }return obj;
  };
  const original=await checksums(db), dump=await db.dumpDataDir(), restore=new PGlite({loadDataDir:dump});
  try{
    assert.deepEqual(await checksums(restore),original);
    const w=actors.find(x=>x.role==="wali");
    const restoredRows=await asUser(restore,w.id,async tx=>(await tx.query("select id from santri")).rows);
    assert.deepEqual(restoredRows,[{id:w.child}]);
    await assert.rejects(asUser(restore,w.id,tx=>attendance(tx,{target:w.child,tanggal:"1907-01-21",jenis:"hifzh",status:"hadir"})),e=>sqlState(e)==="42501");
    console.log("PASS physical backup restored into fresh engine:",TABLES.length,"table checksums, read/write RLS restored; bytes",dump.size);
  }finally{await restore.close();}
  console.log("PASS P4:",JSON.stringify({accounts:actors.length,participants:tiers.reduce((a,b)=>a+b,0),students:pupils.length,totalRequests,statusCounts:counts,results}));
}
try{await main();}catch(e){console.error("FAIL P4:",e);process.exitCode=1;}
finally{if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await db.close();}
