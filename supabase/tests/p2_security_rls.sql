-- P2: jalankan hanya pada PostgreSQL/Supabase lokal dengan data dummy.
-- Semua fixture dan perubahan saklar WA di-rollback; tidak ada worker/gateway.
begin;

create function pg_temp.p2_assert(ok boolean, label text)
returns void language plpgsql as $$begin
  if ok is distinct from true then raise exception 'P2 GAGAL: %', label; end if;
  raise notice 'PASS P2: %', label;
end$$;
create function pg_temp.p2_ditolak(perintah text, kode text, label text)
returns void language plpgsql as $$begin
  begin
    execute perintah;
  exception when others then
    if sqlstate <> kode then raise exception 'P2 %: kode %, diharapkan % (%).',label,sqlstate,kode,sqlerrm; end if;
    raise notice 'PASS P2: %',label; return;
  end;
  raise exception 'P2 GAGAL: % lolos',label;
end$$;

-- Gunakan ID acak di setiap eksekusi.
select set_config('p2.'||k,gen_random_uuid()::text,true)
from unnest(array['admin','hifzh','dini','extra','musyrif','wali1','wali2','rangkap','tanpa','stale',
  'anak1','anak2','nonaktif','h1','d1','d2','e1','global','mati','kosong','hadir1','hadir2','hadir3','hadir4','sem']) k;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
select current_setting('p2.'||k)::uuid,k||'@'||current_setting('p2.admin')||'.invalid',now(),'{"profil_dikelola_admin":true}'
from unnest(array['admin','hifzh','dini','extra','musyrif','wali1','wali2','rangkap','tanpa','stale']) k;
insert into public.profiles(id,nama,peran,peran_tambahan,nomor_whatsapp)
select current_setting('p2.'||k)::uuid,'P2 Fiksi '||k,peran::public.peran,tambahan::public.peran[],nomor
from (values
 ('admin','admin','{}',null),('hifzh','pengajar_hifzh','{}',null),
 ('dini','pengajar_diniyyah','{}',null),('extra','pengajar_ekstrakurikuler','{}',null),
 ('musyrif','musyrif','{}',null),('wali1','wali','{}','6280000000001'),
 ('wali2','wali','{}','6280000000002'),('rangkap','pengajar_hifzh','{pengajar_diniyyah,wali}',null),
 ('tanpa','pengajar_hifzh','{}',null),('stale','wali','{}',null)
) v(k,peran,tambahan,nomor);
insert into public.santri(id,nama,nama_ayah_wali,kelas_id,status_aktif) values
(current_setting('p2.anak1')::uuid,'P2 Santri Satu Fiksi','Wali Fiksi',(select id from kelas where tingkat=1),true),
(current_setting('p2.anak2')::uuid,'P2 Santri Dua Fiksi','Wali Fiksi',(select id from kelas where tingkat=2),true),
(current_setting('p2.nonaktif')::uuid,'P2 Nonaktif Fiksi','Wali Fiksi',(select id from kelas where tingkat=1),false);
insert into public.wali_santri(profile_id,santri_id) values
(current_setting('p2.wali1')::uuid,current_setting('p2.anak1')::uuid),
(current_setting('p2.wali2')::uuid,current_setting('p2.anak2')::uuid),
(current_setting('p2.rangkap')::uuid,current_setting('p2.anak1')::uuid);
insert into public.pengajar_kelas(profile_id,peran,kelas_id)
select current_setting('p2.'||k)::uuid,peran::public.peran,(select id from kelas where tingkat=t)
from (values ('hifzh','pengajar_hifzh',1),('dini','pengajar_diniyyah',1),('extra','pengajar_ekstrakurikuler',1),
 ('musyrif','musyrif',1),('rangkap','pengajar_hifzh',1),('rangkap','pengajar_diniyyah',2),
 ('stale','pengajar_diniyyah',1)) v(k,peran,t);

insert into public.jadwal_sesi(id,jenis,hari,jam_label,mapel,aktif,kelas_id)
select current_setting('p2.'||k)::uuid,jenis::public.sesi_jenis,1,'P2 '||k,'Mapel Fiksi',aktif,
 (select id from kelas where tingkat=t)
from (values ('h1','hifzh',1,true),('d1','diniyyah',1,true),('d2','diniyyah',2,true),
 ('e1','ekstrakurikuler',1,true),('global','diniyyah',null,true),('mati','diniyyah',1,false),
 ('kosong','diniyyah',1,true)) v(k,jenis,t,aktif);

-- WA hanya berupa antrean di memori; worker tidak berjalan.
update public.pengaturan_whatsapp set aktif=true where id;
select set_config('request.jwt.claim.sub',current_setting('p2.dini'),true);
set local role authenticated;
select pg_temp.p2_assert(public.tertaut_kelas_santri(current_setting('p2.anak1')::uuid,'pengajar_diniyyah'),'guru diniyyah melihat kelas tertaut');
select pg_temp.p2_assert(not public.tertaut_kelas_santri(current_setting('p2.anak2')::uuid,'pengajar_diniyyah'),'guru tidak melihat kelas lain');
-- Slot kelas dan jenis valid.
insert into public.kehadiran(id,santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id,mapel) values
(current_setting('p2.hadir1')::uuid,current_setting('p2.anak1')::uuid,'1905-01-01','diniyyah',current_setting('p2.d1')::uuid,'telat',auth.uid(),'Fiqih');
-- Konflik P1, termasuk null: INSERT ... ON CONFLICT DO NOTHING memerlukan INSERT/SELECT saja.
with baru as (
 insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id,mapel) values
 (current_setting('p2.anak1')::uuid,'1905-01-01','diniyyah',current_setting('p2.d1')::uuid,'alpa',auth.uid(),'Fiqih')
 on conflict(santri_id,tanggal,sesi_jenis,jadwal_id) do nothing returning id)
select pg_temp.p2_assert((select count(*) from baru)=0,'duplikat slot tidak menimpa');
insert into public.kehadiran(id,santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values
(current_setting('p2.hadir2')::uuid,current_setting('p2.anak1')::uuid,'1905-01-01','diniyyah',null,'izin',auth.uid()),
(current_setting('p2.hadir3')::uuid,current_setting('p2.anak1')::uuid,'1905-01-01','diniyyah',current_setting('p2.global')::uuid,'hadir',auth.uid());
with baru as (
 insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values
 (current_setting('p2.anak1')::uuid,'1905-01-01','diniyyah',null,'alpa',auth.uid())
 on conflict(santri_id,tanggal,sesi_jenis,jadwal_id) do nothing returning id)
select pg_temp.p2_assert((select count(*) from baru)=0,'duplikat tanpa slot tidak menimpa');
select pg_temp.p2_assert((select status='telat' from public.kehadiran where id=current_setting('p2.hadir1')::uuid),'status lama utuh');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values(current_setting(''p2.anak1'')::uuid,''1905-01-02'',''diniyyah'',current_setting(''p2.d2'')::uuid,''hadir'',auth.uid())',
 '23514','slot berbeda kelas ditolak');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values(current_setting(''p2.anak1'')::uuid,''1905-01-02'',''diniyyah'',current_setting(''p2.h1'')::uuid,''hadir'',auth.uid())',
 '23514','slot berbeda sesi ditolak');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values(current_setting(''p2.anak1'')::uuid,''1905-01-02'',''diniyyah'',current_setting(''p2.mati'')::uuid,''hadir'',auth.uid())',
 '23514','slot nonaktif ditolak');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values(current_setting(''p2.nonaktif'')::uuid,''1905-01-02'',''diniyyah'',current_setting(''p2.d1'')::uuid,''hadir'',auth.uid())',
 '23514','santri nonaktif ditolak');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,status,pengisi_id) values(current_setting(''p2.anak2'')::uuid,''1905-01-02'',''diniyyah'',''hadir'',auth.uid())',
 '42501','RLS mencegah isi kelas asing dengan null slot');
select pg_temp.p2_ditolak('update public.kehadiran set mapel=''Lain'' where id=current_setting(''p2.hadir1'')::uuid','42501','update mapel langsung ditolak');
select pg_temp.p2_ditolak('delete from public.kehadiran where id=current_setting(''p2.hadir1'')::uuid','42501','hapus langsung ditolak');
select pg_temp.p2_ditolak('select public.hitung_penerima_rekap_whatsapp(null)','42501','guru tidak bisa menghitung nomor penerima rekap');
select pg_temp.p2_ditolak('select public.kirim_rekap_whatsapp(''1905-01-01'',''1905-01-02'',null)','42501','guru tidak bisa mengirim rekap');
select pg_temp.p2_ditolak('select nomor_whatsapp from public.profiles','42501','guru tidak bisa membaca nomor pribadi profil');
select pg_temp.p2_assert(public.nomor_whatsapp_saya() is null,'RPC nomor sendiri tidak mengembalikan nomor akun lain');
reset role;

-- Peran rangkap: hak per modul dan larangan menulis anak sendiri.
select set_config('request.jwt.claim.sub',current_setting('p2.rangkap'),true);
set local role authenticated;
select pg_temp.p2_assert(public.tertaut_kelas_santri(current_setting('p2.anak2')::uuid,'pengajar_diniyyah'),'rangkap memperoleh kelas Diniyyah');
select pg_temp.p2_assert(not public.tertaut_kelas_santri(current_setting('p2.anak2')::uuid,'pengajar_hifzh'),'rangkap tidak membawa kelas lintas peran');
select pg_temp.p2_assert(public.wali_dari_santri(current_setting('p2.anak1')::uuid),'rangkap wali tetap membaca anak sendiri');
select pg_temp.p2_ditolak(
 'insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values(current_setting(''p2.anak1'')::uuid,''1905-01-02'',''hifzh'',current_setting(''p2.h1'')::uuid,''hadir'',auth.uid())',
 '42501','rangkap guru-wali tidak menulis kehadiran anak sendiri');
insert into public.kehadiran(id,santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values
(current_setting('p2.hadir4')::uuid,current_setting('p2.anak2')::uuid,'1905-01-01','diniyyah',current_setting('p2.d2')::uuid,'hadir',auth.uid());
reset role;

-- Wali berbeda tidak dapat melihat data anak yang tidak tertaut.
select set_config('request.jwt.claim.sub',current_setting('p2.wali1'),true);
set local role authenticated;
select pg_temp.p2_assert((select count(*) from public.kehadiran where santri_id=current_setting('p2.anak1')::uuid)=3,'wali 1 hanya melihat 3 kehadiran miliknya');
select pg_temp.p2_assert(not exists(select 1 from public.kehadiran where santri_id=current_setting('p2.anak2')::uuid),'wali 1 tidak melihat anak wali 2');
select pg_temp.p2_assert(public.nomor_whatsapp_saya()='6280000000001','wali 1 membaca nomor sendiri melalui RPC');
select pg_temp.p2_ditolak('select nomor_whatsapp from public.profiles','42501','nomor profil tidak dapat dibaca langsung');
select pg_temp.p2_ditolak('select public.wa_identitas_santri(current_setting(''p2.anak2'')::uuid)','42501','RPC identitas internal ditolak bagi wali');
select pg_temp.p2_ditolak('select public.wa_kirim_santri(current_setting(''p2.anak2'')::uuid,''kehadiran'',gen_random_uuid(),''Uji fiksi'',''Uji fiksi'')','42501','RPC pengiriman internal ditolak bagi wali');
reset role;
select set_config('request.jwt.claim.sub',current_setting('p2.wali2'),true);
set local role authenticated;
select pg_temp.p2_assert((select count(*) from kehadiran where santri_id=current_setting('p2.anak2')::uuid)=1,'wali 2 membaca anak sendiri');
select pg_temp.p2_assert(not exists(select 1 from rekap_kehadiran_pekanan where santri_id=current_setting('p2.anak1')::uuid),'view rekap tidak bocor antarwali');
select pg_temp.p2_assert(public.nomor_whatsapp_saya()='6280000000002','wali 2 membaca nomor sendiri');
reset role;

-- Tautan stale dan guru tanpa tautan tidak boleh memberi akses.
select set_config('request.jwt.claim.sub',current_setting('p2.stale'),true);
set local role authenticated;
select pg_temp.p2_assert(not public.boleh_lihat_santri(current_setting('p2.anak1')::uuid),'tautan peran dicabut tidak membuka santri');
select pg_temp.p2_assert(not exists(select 1 from public.kehadiran where id=current_setting('p2.hadir1')::uuid),'tautan stale tidak membuka riwayat');
select pg_temp.p2_ditolak('insert into public.olahraga_sesi(tanggal,kegiatan,pengisi_id) values(''1905-02-01'',''Fiksi'',auth.uid())','42501','tautan stale tidak membuka pembuatan olahraga');
reset role;
select set_config('request.jwt.claim.sub',current_setting('p2.tanpa'),true);
set local role authenticated;
select pg_temp.p2_assert(not exists(select 1 from public.santri),'pengajar tanpa tautan melihat nol santri');
reset role;

select set_config('request.jwt.claim.sub',current_setting('p2.hifzh'),true);
set local role authenticated;
select pg_temp.p2_assert(not exists(select 1 from kehadiran where id=current_setting('p2.hadir1')::uuid),'pengajar Hifzh tidak membaca Diniyyah');
insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values
(current_setting('p2.anak1')::uuid,'1905-01-03','hifzh',current_setting('p2.h1')::uuid,'hadir',auth.uid());
reset role;
select set_config('request.jwt.claim.sub',current_setting('p2.extra'),true);
set local role authenticated;
insert into public.kehadiran(santri_id,tanggal,sesi_jenis,jadwal_id,status,pengisi_id) values
(current_setting('p2.anak1')::uuid,'1905-01-03','ekstrakurikuler',current_setting('p2.e1')::uuid,'telat',auth.uid());
select pg_temp.p2_assert(not exists(select 1 from kehadiran where id=current_setting('p2.hadir1')::uuid),'pengajar ekstra tidak membaca Diniyyah');
reset role;
select set_config('request.jwt.claim.sub',current_setting('p2.musyrif'),true);
set local role authenticated;
select pg_temp.p2_assert(not exists(select 1 from kehadiran where id=current_setting('p2.hadir1')::uuid),'musyrif tidak membaca sesi akademik langsung');
reset role;

-- Admin tetap bisa merevisi melalui RPC berlog, bukan UPDATE/DELETE biasa.
select set_config('request.jwt.claim.sub',current_setting('p2.admin'),true);
set local role authenticated;
select pg_temp.p2_ditolak('update public.kehadiran set status=''alpa'' where id=current_setting(''p2.hadir1'')::uuid','42501','admin tidak dapat mengubah status langsung');
select public.revisi_kehadiran(current_setting('p2.hadir1')::uuid,'sakit','Koreksi fiksi P2');
select pg_temp.p2_assert(exists(select 1 from kehadiran_log_revisi where kehadiran_id=current_setting('p2.hadir1')::uuid and status_lama='telat' and status_baru='sakit'),'RPC revisi admin dan log tetap berfungsi');
select pg_temp.p2_ditolak('delete from public.kehadiran where id=current_setting(''p2.hadir1'')::uuid','42501','admin tidak dapat menghapus riwayat langsung');
select pg_temp.p2_ditolak('update jadwal_sesi set kelas_id=(select id from kelas where tingkat=2) where id=current_setting(''p2.d1'')::uuid','23514','slot dipakai tidak bisa pindah kelas');
select pg_temp.p2_ditolak('update jadwal_sesi set jenis=''hifzh'' where id=current_setting(''p2.d1'')::uuid','23514','slot dipakai tidak bisa pindah sesi');
select pg_temp.p2_ditolak('delete from jadwal_sesi where id=current_setting(''p2.d1'')::uuid','23514','slot dipakai tidak bisa dihapus');
update jadwal_sesi set aktif=false where id=current_setting('p2.d1')::uuid;
delete from jadwal_sesi where id=current_setting('p2.kosong')::uuid;
select pg_temp.p2_assert((select not aktif from jadwal_sesi where id=current_setting('p2.d1')::uuid),'slot dipakai dapat dinonaktifkan');
select pg_temp.p2_assert(not exists(select 1 from jadwal_sesi where id=current_setting('p2.kosong')::uuid),'slot belum dipakai dapat dihapus');
select pg_temp.p2_assert(exists(select 1 from antrean_whatsapp where sumber_id=current_setting('p2.hadir1')::uuid),'trigger WA resmi tetap membuat antrean');
select pg_temp.p2_assert((select count(*) from antrean_whatsapp where sumber_id=current_setting('p2.hadir1')::uuid and wali_profile_id=current_setting('p2.wali1')::uuid)=1,'duplikat simpan tidak membuat antrean WA kedua');
select pg_temp.p2_assert(public.hitung_penerima_rekap_whatsapp(current_setting('p2.anak1')::uuid)=1,'admin boleh menghitung penerima rekap');
select pg_temp.p2_assert(public.kirim_rekap_whatsapp('1905-01-01','1905-01-03',current_setting('p2.anak1')::uuid)=1,'admin boleh membuat antrean rekap');
select pg_temp.p2_ditolak('insert into antrean_whatsapp(jenis,nomor_tujuan,isi) values(''rekap'',''6280000000001'',''Fiksi'')','42501','admin tidak dapat melewati RPC untuk injeksi antrean');
-- Arsip sandi: fitur lama tetap hanya admin, sesuai keputusan pemilik.
insert into arsip_kredensial(nama,email,sandi,peran) values('P2 Arsip Fiksi','p2-arsip@invalid.test','DummyOnly!123','wali');
select pg_temp.p2_assert(exists(select 1 from arsip_kredensial where email='p2-arsip@invalid.test'),'admin tetap membaca arsip kredensial');
reset role;
select set_config('request.jwt.claim.sub',current_setting('p2.wali1'),true);
set local role authenticated;
select pg_temp.p2_assert(not exists(select 1 from arsip_kredensial where email='p2-arsip@invalid.test'),'arsip tidak bocor ke wali');
reset role;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
select pg_temp.p2_assert(public.hitung_penerima_rekap_whatsapp(current_setting('p2.anak1')::uuid)>=1,'worker service_role tetap menghitung penerima');
select pg_temp.p2_assert(has_table_privilege(current_user,'public.antrean_whatsapp','UPDATE'),'worker tetap memiliki izin memperbarui antrean');
reset role;
set local role anon;
select pg_temp.p2_ditolak('select public.wa_nama_profil(current_setting(''p2.wali1'')::uuid)','42501','anon tidak bisa mengambil nama melalui RPC internal');
select pg_temp.p2_ditolak('select public.nomor_whatsapp_saya()','42501','anon tidak dapat memanggil RPC nomor');
select pg_temp.p2_ditolak('select public.wa_kirim_santri_mentah(current_setting(''p2.anak1'')::uuid,''kehadiran'',gen_random_uuid(),''Uji fiksi'')','42501','anon tidak dapat memasukkan antrean WA');
reset role;
rollback;
