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
  const files = fs.readdirSync(dir).filter(x => x.endsWith(".sql")).sort();
  const migrasiP2 = files.find(f=>f.includes("p2_pengamanan_integritas"));
  const migrasiP5 = files.find(f=>f.includes("p5_optimasi_rls_indeks"));
  assert.ok(migrasiP5);
  assert.ok(migrasiP2);
  for (const f of files.filter(f=>f<migrasiP2)) {
    try { await db.exec(fs.readFileSync(new URL(f, dir), "utf8")); }
    catch(e) { throw new Error("Migration " + f + ": " + e.message, {cause:e}); }
  }
  // Simulate upgrading a populated installation. Old, imperfect records
  // must survive the migration; new invalid records are refused.
  const fingerprint = async () => (await db.query(
    "select md5(string_agg(row_to_json(k)::text, '' order by id)) as hash from public.kehadiran k"
  )).rows[0].hash;
  await db.exec(`
    insert into auth.users(id,email,raw_app_meta_data)
      values('00000000-0000-4000-8000-000000000001','historis@invalid.test','{"profil_dikelola_admin":true}');
    insert into profiles(id,nama,peran)
      values('00000000-0000-4000-8000-000000000001','Historis Fiksi','admin');
    insert into kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id)
      select s.id,'1900-01-01','diniyyah',j.id,'hadir','00000000-0000-4000-8000-000000000001'
      from santri s cross join jadwal_sesi j where j.jenis='hifzh' limit 1;
  `);
  const before = await fingerprint();
  assert.ok(before, "historical attendance fixture exists");
  assert.equal((await db.query("select has_function_privilege('anon','public.wa_kirim_santri(uuid,text,uuid,text,text)','execute') as allowed")).rows[0].allowed,true);
  await db.exec(fs.readFileSync(new URL(migrasiP2,dir),"utf8"));
  const example = `select public.tanggal_indonesia('2026-12-29'::date), public.wa_bulan_tahun('2026-12-29'::date), public.wa_bungkus('Fiksi','Santri Fiksi','Contoh',null), public.wa_hari_tanggal_waktu('2026-12-29T03:00:00Z'), public.wa_hijriah('2026-12-29'::date), public.wa_rupiah(1234567), public.wa_tanggal_lengkap('2026-12-29'::date), public.wa_tanggal_waktu('2026-12-29T03:00:00Z')`;
  const priorFormatting = (await db.query(example)).rows;
  const policyMeta = async () => (await db.query(`select schemaname,tablename,policyname,permissive,roles,cmd from pg_policies order by 1,2,3`)).rows;
  const priorPolicies = await policyMeta();
  await db.exec(fs.readFileSync(new URL(migrasiP5,dir),'utf8'));
  assert.deepEqual((await db.query(example)).rows,priorFormatting,'8 formatter results unchanged');
  assert.deepEqual(await policyMeta(),priorPolicies,'policy metadata unchanged');
  console.log('PASS P5 optimization: formatter outputs and policy metadata unchanged');

  assert.equal(await fingerprint(),before,"historical attendance records preserved");
  assert.equal((await db.query("select has_function_privilege('anon','public.wa_kirim_santri(uuid,text,uuid,text,text)','execute') as allowed")).rows[0].allowed,false);
  console.log("PASS existing data upgrade and formerly public WhatsApp RPC closed");
  console.log("PASS migrations:", files.length, (await db.query("select version()")).rows[0].version);
  const notices = [];
  const sql = fs.readFileSync(new URL("./p2_security_rls.sql", import.meta.url),"utf8");
  const hasil = await db.exec(sql, {onNotice: n => {if(n.message.startsWith("PASS P2:")) {notices.push(n.message);console.log(n.message);}}});
  // PGlite versions differ in notice handling; success means all
  // assertions completed without error and rolled back.
  console.log("PASS P2 SQL (all assertions executed and rolled back):", notices.length, "notices;", hasil.length, "statements");
  await db.exec(fs.readFileSync(new URL(migrasiP2,dir),"utf8"));
  await db.exec(sql);
  console.log("PASS P2 migration reapplied and SQL regression repeated");
  await db.exec(fs.readFileSync(new URL(migrasiP5,dir),'utf8')); await db.exec(sql); console.log("PASS optimization reapplied and RLS assertions repeated");
  assert.equal(await fingerprint(),before,"historical attendance unchanged after regression");
  await db.exec(fs.readFileSync(new URL("./status_telat_rls.sql",import.meta.url),"utf8"));
  console.log("PASS existing Telat RLS regression");
} catch(e) {
  console.error(e.message, e.code ?? "", e.detail ?? "", e.where ?? "", e.cause?.message ?? "");
  process.exitCode = 1;
} finally { await db.close(); }
