-- PGlite only. Caller seeds two classes plus admin and guardian.
begin;
insert into kelas(tingkat,nama) values(3,'Kelas 3');
insert into semester(nama,jenis,tahun_ajaran,tanggal_mulai,tanggal_selesai) values
('QA I','gasal','1904','1904-01-01','1904-06-30'),
('QA II','genap','1904','1904-07-01','1904-12-31');
insert into santri(nama,nama_ayah_wali,kelas_id)
select 'QA '||tingkat||'-'||n,'Wali QA',id from kelas cross join generate_series(1,10) n;
do $$
declare actor uuid; i int;
begin
  for i in 1..3 loop
    actor := gen_random_uuid();
    insert into auth.users(id,email_confirmed_at) values(actor,now());
    insert into profiles(id,nama,peran) values(actor,'Wali QA '||i,'wali');
    insert into wali_santri(profile_id,santri_id)
      select actor,s.id from santri s join kelas k on s.kelas_id=k.id where k.tingkat=i;
  end loop;
end $$;
insert into catatan_musyrif(santri_id,pelapor_id,pelapor_nama,kategori,isi,tanggal)
select s.id,p.id,'QA','adab','Catatan uji pondok','1904-01-01' from santri s cross join profiles p where p.peran='admin';
insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)
select s.id,'1904-01-01','QA',85,p.id from santri s cross join profiles p where p.peran='admin';
select set_config('request.jwt.claim.sub',(select id::text from profiles where nama='Wali QA 1'),true);
set local role authenticated;
do $$ begin
  if (select count(*) from santri)<>10 or exists(select from santri where nama not like 'QA 1-%')
    or (select count(*) from catatan_musyrif)<>10 or (select count(*) from diniyyah_nilai_harian)<>10
  then raise exception 'Cohort visibility mismatch'; end if;
end $$;
rollback;
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_any_column_privilege(r,'public.arsip_kredensial','SELECT,INSERT,UPDATE')
      or has_table_privilege(r,'public.arsip_kredensial','DELETE')
    then raise exception 'Archive privileges remain for %',r; end if;
  end loop;
end $$;
