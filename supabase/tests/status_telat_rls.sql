-- Run on isolated LOCAL/STAGING after migration 20261219080000. Never production.
-- All dummy records roll back. Existing enum values, role restrictions and views tested.
begin;
select set_config('qa.telat_anak',gen_random_uuid()::text,true),
       set_config('qa.telat_lain',gen_random_uuid()::text,true),
       set_config('qa.telat_sem',gen_random_uuid()::text,true),
       set_config('qa.telat_pengajar',gen_random_uuid()::text,true),
       set_config('qa.telat_admin',gen_random_uuid()::text,true),
       set_config('qa.telat_wali',gen_random_uuid()::text,true),
       set_config('qa.telat_olahraga',gen_random_uuid()::text,true);
insert into public.santri(id,nama,nama_ayah_wali,kelas_id)
select current_setting(k)::uuid,'__uji_telat__'||k,'Wali fiksi',(select id from public.kelas order by tingkat limit 1)
from unnest(array['qa.telat_anak','qa.telat_lain']) k;
insert into public.semester(id,nama,jenis,tahun_ajaran,tanggal_mulai,tanggal_selesai)
values(current_setting('qa.telat_sem')::uuid,'__uji_telat__','gasal',current_setting('qa.telat_sem'),'1904-01-01','1904-06-30');
insert into auth.users(id,email,email_confirmed_at)
select current_setting(k)::uuid,current_setting(k)||'@invalid.test',now()
from unnest(array['qa.telat_pengajar','qa.telat_admin','qa.telat_wali']) k;
insert into public.profiles(id,nama,peran) values
(current_setting('qa.telat_pengajar')::uuid,'Pengajar fiksi','pengajar_hifzh'),
(current_setting('qa.telat_admin')::uuid,'Admin fiksi','admin'),
(current_setting('qa.telat_wali')::uuid,'Wali fiksi','wali');
insert into public.wali_santri(profile_id,santri_id)
values(current_setting('qa.telat_wali')::uuid,current_setting('qa.telat_anak')::uuid);
insert into public.pengajar_kelas(profile_id,peran,kelas_id)
select current_setting('qa.telat_pengajar')::uuid,'pengajar_hifzh',kelas_id from public.santri where id=current_setting('qa.telat_anak')::uuid;
select set_config('request.jwt.claim.sub',current_setting('qa.telat_pengajar'),true);
set local role authenticated;
insert into public.kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id) values
(current_setting('qa.telat_anak')::uuid,'1904-01-04','hifzh','hadir',auth.uid()),
(current_setting('qa.telat_anak')::uuid,'1904-01-05','hifzh','telat',auth.uid()),
(current_setting('qa.telat_anak')::uuid,'1904-01-06','hifzh','alpa',auth.uid()),
(current_setting('qa.telat_lain')::uuid,'1904-01-05','hifzh','telat',auth.uid());
do $$
begin
  if not exists (select 1 from public.rekap_kehadiran_pekanan where santri_id=current_setting('qa.telat_anak')::uuid and jumlah_hadir=1 and jumlah_telat=1 and jumlah_alpa=1 and total_sesi=3) then
    raise exception 'Rekap pekanan Telat tidak akurat';
  end if;
  begin
    insert into public.kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id)
    values(current_setting('qa.telat_anak')::uuid,'1904-01-05','diniyyah','telat',auth.uid());
    raise exception 'Pengajar Hifzh tidak boleh menulis Diniyyah';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('qa.telat_admin'),true);
set local role authenticated;
select public.revisi_kehadiran(
  (select id from public.kehadiran where santri_id=current_setting('qa.telat_anak')::uuid and tanggal='1904-01-06'),
  'telat','Koreksi fiksi');
do $$
begin
  if not exists (
    select 1 from public.kehadiran_log_revisi l join public.kehadiran k on k.id=l.kehadiran_id
    where k.santri_id=current_setting('qa.telat_anak')::uuid and l.status_lama='alpa' and l.status_baru='telat'
  ) then raise exception 'Log revisi Telat tidak tercatat'; end if;
  if not exists (
    select 1 from public.rekap_kehadiran_semester where semester_id=current_setting('qa.telat_sem')::uuid
    and santri_id=current_setting('qa.telat_anak')::uuid and jumlah_hadir=1 and jumlah_telat=2 and jumlah_alpa=0 and total_sesi=3
  ) then raise exception 'Rekap semester setelah revisi tidak akurat'; end if;
end $$;
insert into public.olahraga_sesi(id,tanggal,kegiatan,pengisi_id)
values(current_setting('qa.telat_olahraga')::uuid,'1904-01-07','Olahraga fiksi',auth.uid());
insert into public.olahraga_kehadiran(olahraga_sesi_id,santri_id,status)
values(current_setting('qa.telat_olahraga')::uuid,current_setting('qa.telat_anak')::uuid,'telat');
reset role;
select set_config('request.jwt.claim.sub',current_setting('qa.telat_wali'),true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.rekap_kehadiran_pekanan where santri_id=current_setting('qa.telat_lain')::uuid)
    or exists (select 1 from public.rekap_kehadiran_semester where santri_id=current_setting('qa.telat_lain')::uuid)
  then raise exception 'Rekap anak lain bocor'; end if;
  if not exists (select 1 from public.rekap_kehadiran_semester where santri_id=current_setting('qa.telat_anak')::uuid and jumlah_telat=2)
  then raise exception 'Wali tidak melihat status Telat anak tertaut'; end if;
  begin
    insert into public.kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id)
    values(current_setting('qa.telat_anak')::uuid,'1904-01-08','hifzh','telat',auth.uid());
    raise exception 'Wali tidak boleh mengubah kehadiran';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
