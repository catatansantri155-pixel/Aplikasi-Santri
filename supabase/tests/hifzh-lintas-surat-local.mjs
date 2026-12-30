/** Disposable PostgreSQL/PGlite. No credentials, network or hosted database. */
import fs from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
try {
  // Minimal Auth/Storage catalog for running actual Postgres migrations.
  // Emulate Supabase default grants, not its HTTP/Auth/Storage services.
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
  const dir = new URL("../migrations/", import.meta.url);
  const files = fs.readdirSync(dir).filter(x=>x.endsWith(".sql")).sort();
  const target = files.find(f=>f.includes("hifzh_lintas_surat"));
  assert.ok(target);
  for (const f of files.filter(f=>f!==target)) await db.exec(fs.readFileSync(new URL(f,dir),"utf8"));
  const teacher="00000000-0000-4000-8000-000000000011", parent="00000000-0000-4000-8000-000000000012", admin="00000000-0000-4000-8000-000000000013", child="00000000-0000-4000-8000-000000000014", other="00000000-0000-4000-8000-000000000015";
  await db.exec(`
    insert into auth.users(id,email,raw_app_meta_data)
    values ('${teacher}','teacher@invalid.test','{"profil_dikelola_admin":true}'),('${parent}','parent@invalid.test','{"profil_dikelola_admin":true}'),('${admin}','admin@invalid.test','{"profil_dikelola_admin":true}');
    insert into profiles(id,nama,peran) values ('${teacher}','Guru Fiksi','pengajar_hifzh'),('${parent}','Wali Fiksi','wali'),('${admin}','Admin Fiksi','admin');
    insert into santri(id,nama,nama_ayah_wali,kelas_id) values ('${child}','Santri Fiksi','Wali Fiksi',(select id from kelas where tingkat=1)),('${other}','Santri Lain Fiksi','Wali Lain Fiksi',(select id from kelas where tingkat=2));
    insert into pengajar_kelas(profile_id,peran,kelas_id) values ('${teacher}','pengajar_hifzh',(select id from kelas where tingkat=1));
    insert into wali_santri(profile_id,santri_id) values ('${parent}','${child}');
    insert into wali_whatsapp(profile_id,nomor) values ('${parent}','6280000000001');
    insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id) values ('${child}','2026-12-29','Fiksi','BR',1,'Nama surat lama',5,10,'${teacher}');
  `);
  const fingerprint = async ()=>(await db.query("select md5(string_agg((to_jsonb(s)-'surat_sampai')::text,'' order by id)) as hash from hifzh_setoran s where tanggal_masehi='2026-12-29'")).rows[0].hash;
  const acl = async ()=>(await db.query("select oid::regprocedure::text as fn,proacl::text,prosecdef,proconfig from pg_proc where oid in ('public.antrekan_whatsapp_setoran()'::regprocedure,'public.kirim_rekap_whatsapp(date,date,uuid)'::regprocedure) order by fn")).rows;
  const policies = async ()=>(await db.query("select * from pg_policies where schemaname='public' and tablename='hifzh_setoran' order by policyname")).rows;
  const before=await fingerprint(), aclBefore=await acl(), policyBefore=await policies();
  await db.exec(fs.readFileSync(new URL(target,dir),"utf8"));
  assert.equal(await fingerprint(),before);
  assert.deepEqual(await acl(),aclBefore);
  assert.deepEqual(await policies(),policyBefore);
  assert.equal((await db.query("select surat_sampai from hifzh_setoran where tanggal_masehi='2026-12-29'")).rows[0].surat_sampai,null);
  console.log("PASS: upgrade legacy data, ACL fungsi dan RLS tetap sama.");
  // WhatsApp hanya antrean fiksi di Postgres lokal (tidak ada worker).
  await db.exec(`update pengaturan_whatsapp set aktif=true where id; select set_config('request.jwt.claim.sub','${teacher}',false); set role authenticated;`);
  const insert = (k,awal,akhir,dari,sampai,santri=child) => db.query("insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,surat_sampai,ayat_dari,ayat_sampai,penyimak_id) values ($1,'2026-12-30','Fiksi',$2,1,$3,$4,$5,$6,auth.uid()) returning id,nilai_huruf", [santri,k,awal,akhir,dari,sampai]);
  const ids=[];
  for (const k of ["BC","BR","TS","TS1","TS2","TS3","TST","LM"]) {
    const {rows:[r]}=await insert(k,"Al-Baqarah","Ali Imran",210,13);
    assert.ok(["L","U"].includes(r.nilai_huruf)); ids.push(r.id);
  }
  for (const r of [
    ["Al-Baqarah",null,210,13],["Al-Baqarah","Al-Fatihah",210,1],
    ["Al-Baqarah","Ali Imran",287,13],["Al-Baqarah","Ali Imran",210,201],
    ["Al-Baqarah","Ali Imran",210,0],["Al-Baqarah","Tidak dikenal",210,13]
  ]) await assert.rejects(()=>insert("BR",...r), e=>e.code==="23514");
  await assert.rejects(()=>insert("BR","Al-Baqarah","Ali Imran",210,13,other), e=>e.code==="42501");
  await db.query("update hifzh_setoran set surat_sampai=null, ayat_sampai=220 where id=$1", [ids[0]]);
  assert.equal((await db.query("select surat_sampai from hifzh_setoran where id=$1",[ids[0]])).rows[0].surat_sampai,null);
  const same=await insert("BR","Al-Baqarah",null,1,10);
  console.log("PASS: semua jenis setoran, koreksi, satu surat, rentang invalid, batas kelas.");
  await db.exec("reset role");
  assert.ok((await db.query("select isi from antrean_whatsapp where sumber_id=$1",[ids[1]])).rows.some(r=>r.isi.includes("Al-Baqarah ayat 210 - Ali Imran ayat 13")));
  assert.ok((await db.query("select isi from antrean_whatsapp where sumber_id=$1",[same.rows[0].id])).rows.some(r=>r.isi.includes("Al-Baqarah ayat 1-10")));
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false); set role authenticated;`);
  // Tambahan setoran berurutan terbaru agar rekap menampilkan lintas surat.
  await db.exec("reset role");
  await db.query("update hifzh_setoran set created_at=now()+interval '1 minute' where id=$1",[ids[1]]);
  await db.exec("set role authenticated");
  await db.query("select public.kirim_rekap_whatsapp('2026-12-30','2026-12-30',$1)",[child]);
  await db.exec("reset role");
  assert.ok((await db.query("select isi from antrean_whatsapp where jenis='rekap'")).rows.some(r=>r.isi.includes("Al-Baqarah ayat 210 - Ali Imran ayat 13")));
  await db.exec(`select set_config('request.jwt.claim.sub','${parent}',false);set role authenticated;`);
  assert.ok((await db.query("select surat_sampai from hifzh_setoran where id=$1",[ids[1]])).rows.some(r=>r.surat_sampai==="Ali Imran"));
  await assert.rejects(()=>insert("BR","Al-Baqarah","Ali Imran",210,13),e=>e.code==="42501");
  await db.exec("reset role");
  console.log("PASS: antrean WA harian dan rekap, wali membaca tanpa hak tulis.");
} catch(e) {
  console.error(e.message,e.code ?? "",e.detail ?? "",e.where ?? "");
  process.exitCode=1;
} finally { await db.close(); }
