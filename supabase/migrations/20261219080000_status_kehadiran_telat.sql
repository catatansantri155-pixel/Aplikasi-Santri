-- Tambah status Telat tanpa mengubah baris lama, RLS, hak akses, atau RPC.
-- Bandingkan enum sebagai text untuk menghindari penggunaan nilai enum baru
-- sebelum COMMIT. Kolom view ditambahkan di akhir agar kompatibel.
alter type public.status_kehadiran add value if not exists 'telat';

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
  k.sesi_jenis,
  count(*) filter (where k.status::text = 'telat') as jumlah_telat
from public.kehadiran k
join public.santri s on s.id = k.santri_id
group by k.santri_id, s.nama, s.kelas_id, date_trunc('week', k.tanggal), k.sesi_jenis;

comment on view public.rekap_kehadiran_pekanan is
  'Jumlah Hadir/Sakit/Izin/Alpa/Telat per santri per pekan per jenis sesi (pekan_mulai = hari Senin pekan tsb).';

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
  k.sesi_jenis,
  count(*) filter (where k.status::text = 'telat') as jumlah_telat
from public.kehadiran k
join public.santri s on s.id = k.santri_id
join public.semester sm on k.tanggal between sm.tanggal_mulai and sm.tanggal_selesai
group by sm.id, sm.nama, sm.jenis, k.santri_id, s.nama, s.kelas_id, k.sesi_jenis;

comment on view public.rekap_kehadiran_semester is
  'Jumlah Hadir/Sakit/Izin/Alpa/Telat per santri per semester per jenis sesi, berdasarkan tanggal kehadiran yang jatuh di rentang tanggal semester.';

notify pgrst, 'reload schema';
