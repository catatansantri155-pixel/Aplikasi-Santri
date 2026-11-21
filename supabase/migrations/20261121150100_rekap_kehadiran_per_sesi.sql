-- Rekap kehadiran per JENIS SESI (perintah user 21 Nov 2026):
-- view rekap pekanan & semesteran sebelumnya menggabungkan sesi
-- hifzh + diniyyah dalam satu angka, sehingga rekap yang dilihat
-- pengajar diniyyah ikut memuat sesi hifzh (dan sebaliknya).
-- Kedua view kini mengelompokkan juga per sesi_jenis; kolom baru
-- ditambahkan di AKHIR daftar kolom agar CREATE OR REPLACE VIEW
-- tetap sah dan pemanggil lama tidak berubah perilakunya (aplikasi
-- menyaring per peran di lapisan data).
--
-- security_invoker tetap true: RLS tabel kehadiran tetap berlaku
-- untuk akun yang membaca view ini.

create or replace view public.rekap_kehadiran_pekanan
with (security_invoker = true) as
select
  k.santri_id,
  s.nama as santri_nama,
  s.kelas_id,
  date_trunc('week', k.tanggal)::date as pekan_mulai,
  count(*) filter (where k.status = 'hadir') as jumlah_hadir,
  count(*) filter (where k.status = 'sakit') as jumlah_sakit,
  count(*) filter (where k.status = 'izin')  as jumlah_izin,
  count(*) filter (where k.status = 'alpa')  as jumlah_alpa,
  count(*) as total_sesi,
  k.sesi_jenis
from public.kehadiran k
join public.santri s on s.id = k.santri_id
group by k.santri_id, s.nama, s.kelas_id, date_trunc('week', k.tanggal), k.sesi_jenis;

comment on view public.rekap_kehadiran_pekanan is
  'Jumlah Hadir/Sakit/Izin/Alpa per santri per pekan per jenis sesi (pekan_mulai = hari Senin pekan tsb).';

create or replace view public.rekap_kehadiran_semester
with (security_invoker = true) as
select
  sm.id as semester_id,
  sm.nama as semester_nama,
  sm.jenis as semester_jenis,
  k.santri_id,
  s.nama as santri_nama,
  s.kelas_id,
  count(*) filter (where k.status = 'hadir') as jumlah_hadir,
  count(*) filter (where k.status = 'sakit') as jumlah_sakit,
  count(*) filter (where k.status = 'izin')  as jumlah_izin,
  count(*) filter (where k.status = 'alpa')  as jumlah_alpa,
  count(*) as total_sesi,
  k.sesi_jenis
from public.kehadiran k
join public.santri s on s.id = k.santri_id
join public.semester sm on k.tanggal between sm.tanggal_mulai and sm.tanggal_selesai
group by sm.id, sm.nama, sm.jenis, k.santri_id, s.nama, s.kelas_id, k.sesi_jenis;

comment on view public.rekap_kehadiran_semester is
  'Jumlah Hadir/Sakit/Izin/Alpa per santri per semester per jenis sesi, berdasarkan tanggal kehadiran yang jatuh di rentang tanggal semester.';

notify pgrst, 'reload schema';
