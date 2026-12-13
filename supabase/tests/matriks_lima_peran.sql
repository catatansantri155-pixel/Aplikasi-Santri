-- Five-role write matrix. All records and role changes are rolled back; no email.
begin;
select set_config('qa.role_child',gen_random_uuid()::text,true);
select set_config('qa.role_sem',gen_random_uuid()::text,true);
insert into santri(id,nama,nama_ayah_wali,kelas_id)values(current_setting('qa.role_child')::uuid,'__audit_role_matrix__','Fixture',(select id from kelas order by tingkat limit 1));
insert into semester(id,nama,jenis,tahun_ajaran,tanggal_mulai,tanggal_selesai)values(current_setting('qa.role_sem')::uuid,'__audit_role_sem__','gasal',current_setting('qa.role_sem'),'1903-01-01','1903-06-30');
select set_config('qa.role_actor',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at)values(current_setting('qa.role_actor')::uuid,current_setting('qa.role_actor')||'@invalid.test',now());
insert into profiles(id,nama,peran)values(current_setting('qa.role_actor')::uuid,'Fixture','admin');
select set_config('request.jwt.claim.sub',current_setting('qa.role_actor'),true);
set local role authenticated;
do $$ begin
  begin
    insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture','BR',1,'Al-Fatihah',1,2,auth.uid());
    raise exception 'Unexpected admin insert into hifzh_setoran';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    insert into hifzh_ujian(santri_id,semester_id,juz,halaman,penguji_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,1,2,auth.uid());
    raise exception 'Unexpected admin insert into hifzh_ujian';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture1',90,auth.uid());
    raise exception 'Unexpected admin insert into diniyyah_nilai_harian';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    insert into diniyyah_ujian(santri_id,semester_id,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,'Fixture1',90,auth.uid());
    raise exception 'Unexpected admin insert into diniyyah_ujian';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    insert into kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id) values(current_setting('qa.role_child')::uuid,'1903-01-01','hifzh','hadir',auth.uid());
    raise exception 'Unexpected admin insert into kehadiran';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('qa.role_actor',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at)values(current_setting('qa.role_actor')::uuid,current_setting('qa.role_actor')||'@invalid.test',now());
insert into profiles(id,nama,peran)values(current_setting('qa.role_actor')::uuid,'Fixture','pengajar_hifzh');
select set_config('request.jwt.claim.sub',current_setting('qa.role_actor'),true);
set local role authenticated;
insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture','BR',1,'Al-Fatihah',1,2,auth.uid());
insert into hifzh_ujian(santri_id,semester_id,juz,halaman,penguji_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,2,2,auth.uid());
do $$begin begin insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture2',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: pengajar_hifzh/diniyyah';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into diniyyah_ujian(santri_id,semester_id,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,'Fixture2',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: pengajar_hifzh/ujian_diniyyah';exception when insufficient_privilege then null;end;end$$;
insert into kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id)
values(current_setting('qa.role_child')::uuid,'1903-01-01','hifzh','hadir',auth.uid());
select set_config('qa.teacher_hifzh',auth.uid()::text,true);
reset role;
select set_config('qa.role_actor',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at)values(current_setting('qa.role_actor')::uuid,current_setting('qa.role_actor')||'@invalid.test',now());
insert into profiles(id,nama,peran)values(current_setting('qa.role_actor')::uuid,'Fixture','pengajar_diniyyah');
select set_config('request.jwt.claim.sub',current_setting('qa.role_actor'),true);
set local role authenticated;
do $$begin begin insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture','BR',1,'Al-Fatihah',1,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: pengajar_diniyyah/hifzh';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into hifzh_ujian(santri_id,semester_id,juz,halaman,penguji_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,3,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: pengajar_diniyyah/ujian_hifzh';exception when insufficient_privilege then null;end;end$$;
insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture3',90,auth.uid());
insert into diniyyah_ujian(santri_id,semester_id,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,'Fixture3',90,auth.uid());
insert into kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id)
values(current_setting('qa.role_child')::uuid,'1903-01-01','diniyyah','hadir',auth.uid());
select set_config('qa.teacher_diniyyah',auth.uid()::text,true);
reset role;
select set_config('qa.role_actor',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at)values(current_setting('qa.role_actor')::uuid,current_setting('qa.role_actor')||'@invalid.test',now());
insert into profiles(id,nama,peran)values(current_setting('qa.role_actor')::uuid,'Fixture','musyrif');
select set_config('request.jwt.claim.sub',current_setting('qa.role_actor'),true);
set local role authenticated;
do $$begin begin insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture','BR',1,'Al-Fatihah',1,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: musyrif/hifzh';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into hifzh_ujian(santri_id,semester_id,juz,halaman,penguji_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,4,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: musyrif/ujian_hifzh';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture4',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: musyrif/diniyyah';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into diniyyah_ujian(santri_id,semester_id,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,'Fixture4',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: musyrif/ujian_diniyyah';exception when insufficient_privilege then null;end;end$$;
reset role;
select set_config('qa.role_actor',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at)values(current_setting('qa.role_actor')::uuid,current_setting('qa.role_actor')||'@invalid.test',now());
insert into profiles(id,nama,peran)values(current_setting('qa.role_actor')::uuid,'Fixture','wali');
select set_config('request.jwt.claim.sub',current_setting('qa.role_actor'),true);
set local role authenticated;
do $$begin begin insert into hifzh_setoran(santri_id,tanggal_masehi,tanggal_hijriah,jenis,halaman,surat,ayat_dari,ayat_sampai,penyimak_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture','BR',1,'Al-Fatihah',1,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: wali/hifzh';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into hifzh_ujian(santri_id,semester_id,juz,halaman,penguji_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,5,2,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: wali/ujian_hifzh';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into diniyyah_nilai_harian(santri_id,tanggal,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,'1903-01-01','Fixture5',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: wali/diniyyah';exception when insufficient_privilege then null;end;end$$;
do $$begin begin insert into diniyyah_ujian(santri_id,semester_id,mapel,nilai,pengisi_id)values(current_setting('qa.role_child')::uuid,current_setting('qa.role_sem')::uuid,'Fixture5',90,auth.uid());raise exception 'FORBIDDEN WRITE PASSED: wali/ujian_diniyyah';exception when insufficient_privilege then null;end;end$$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('qa.teacher_hifzh'),true);
set local role authenticated;
do $$ begin
  if not exists(select from hifzh_ujian where santri_id=current_setting('qa.role_child')::uuid)
    or exists(select from diniyyah_ujian) or exists(select from diniyyah_nilai_harian)
    or exists(select from kehadiran where sesi_jenis='diniyyah')
  then raise exception 'Hifzh read scope'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.teacher_diniyyah'),true);
do $$ begin
  if not exists(select from diniyyah_ujian where santri_id=current_setting('qa.role_child')::uuid)
    or exists(select from hifzh_ujian) or exists(select from hifzh_setoran)
    or exists(select from kehadiran where sesi_jenis='hifzh')
  then raise exception 'Diniyyah read scope'; end if;
end $$;
reset role;
rollback;
select 'PASS: five-role matrix; allowed writes work, cross-role academic writes denied, all fixtures rolled back.' hasil;
