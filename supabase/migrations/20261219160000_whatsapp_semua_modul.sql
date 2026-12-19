-- =====================================================================
-- 20261219160000_whatsapp_semua_modul.sql
-- Perluasan laporan WhatsApp ke wali (perintah user 19 Des 2026):
-- 1) Pemicu antrean untuk SEMUA modul per santri: perizinan
--    (pengajuan + perubahan status), penilaian harian diniyyah,
--    ujian diniyyah, ujian hifzh, tagihan (terbit), pembayaran
--    (diajukan + keputusan), catatan musyrif, kesehatan
--    (catatan + perubahan status), kehadiran olahraga, informasi
--    pondok terbit, dan kalender pondok baru.
-- 2) Format pesan profesional untuk semua jenis termasuk setoran
--    dan kehadiran: markup WhatsApp *tebal* dan _miring_, paragraf
--    rapi, emot secukupnya tanpa emot muka.
-- 3) Rekap keseluruhan per santri (pekan/bulan/rentang bebas)
--    lewat fungsi kirim_rekap_whatsapp() yang dipanggil admin.
-- Syarat tetap: saklar pengaturan_whatsapp.aktif menyala dan wali
-- punya nomor; anti-duplikat unik (jenis, sumber_id, wali).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Perluas jenis antrean.
-- ---------------------------------------------------------------------
alter table public.antrean_whatsapp
  drop constraint if exists antrean_whatsapp_jenis_check;
alter table public.antrean_whatsapp
  add constraint antrean_whatsapp_jenis_check check (jenis in (
    'setoran', 'kehadiran', 'uji', 'perizinan', 'penilaian',
    'ujian_diniyyah', 'ujian_hifzh', 'tagihan', 'pembayaran',
    'catatan', 'kesehatan', 'olahraga', 'informasi', 'kalender',
    'rekap'
  ));

-- ---------------------------------------------------------------------
-- Pembantu format.
-- ---------------------------------------------------------------------
create or replace function public.wa_aktif()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((select aktif from public.pengaturan_whatsapp where id), false);
$$;

create or replace function public.wa_rupiah(p_nominal bigint)
returns text language sql immutable
as $$
  select 'Rp' || regexp_replace(p_nominal::text, '(\d)(?=(\d{3})+$)', '\1.', 'g');
$$;

create or replace function public.wa_tanggal_waktu(p_waktu timestamptz)
returns text language sql immutable
as $$
  select public.tanggal_indonesia((p_waktu at time zone 'Asia/Jakarta')::date)
    || ' pukul ' || to_char(p_waktu at time zone 'Asia/Jakarta', 'HH24.MI') || ' WIB';
$$;

create or replace function public.wa_hari_tanggal_waktu(p_waktu timestamptz)
returns text language sql immutable
as $$
  select (array['Ahad','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])
      [extract(dow from (p_waktu at time zone 'Asia/Jakarta'))::int + 1] || ', ' ||
    public.tanggal_indonesia((p_waktu at time zone 'Asia/Jakarta')::date) ||
    ' pukul ' || to_char(p_waktu at time zone 'Asia/Jakarta', 'HH24.MI') || ' WIB';
$$;

create or replace function public.wa_nama_profil(p_id uuid)
returns text language sql stable security definer set search_path = public
as $$
  select coalesce((select nama from public.profiles where id = p_id), '-');
$$;

create or replace function public.wa_bulan_tahun(p_tanggal date)
returns text language sql immutable
as $$
  select (array['Januari','Februari','Maret','April','Mei','Juni','Juli',
           'Agustus','September','Oktober','November','Desember'])
      [extract(month from p_tanggal)::int] || ' ' ||
    extract(year from p_tanggal)::int::text;
$$;

/**
 * Bungkus profesional semua pesan:
 * salam, judul tebal ber-emot, baris santri/tanggal, rincian,
 * penutup doa, keterangan otomatis miring.
 */
create or replace function public.wa_bungkus(
  p_judul text, p_nama_santri text, p_rincian text,
  p_nama_wali text default null)
returns text language sql immutable
as $$
  select
    'Assalamualaikum warahmatullahi wabarakatuh.' || chr(10) ||
    case when coalesce(trim(p_nama_wali), '') <> ''
      then 'Bapak/Ibu *' || trim(p_nama_wali) || '* yang dirahmati Allah,' || chr(10)
      else '' end ||
    chr(10) ||
    '*' || p_judul || '*' || chr(10) ||
    case when coalesce(trim(p_nama_santri), '') <> ''
      then 'Ananda: *' || trim(p_nama_santri) || '*' || chr(10)
      else '' end ||
    chr(10) || p_rincian || chr(10) || chr(10) ||
    'Jazakumullah khairan atas doa dan dukungannya. 🌙' || chr(10) ||
    '_Pesan otomatis dari Aplikasi Monitoring Santri Minhajus Sunnah Magelang._';
$$;

/** Antrekan pesan untuk semua wali bernomor dari satu santri. */
create or replace function public.wa_kirim_santri(
  p_santri_id uuid, p_jenis text, p_sumber_id uuid,
  p_judul text, p_rincian text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.wa_aktif() then return; end if;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select ws.profile_id, p_santri_id, p_jenis, p_sumber_id, ww.nomor,
    public.wa_bungkus(p_judul, public.wa_nama_santri(p_santri_id),
      p_rincian, pr.nama)
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  where ws.santri_id = p_santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
end;
$$;

create or replace function public.wa_nama_santri(p_santri_id uuid)
returns text language sql stable security definer set search_path = public
as $$
  select coalesce((select nama from public.santri where id = p_santri_id), 'santri');
$$;

-- ---------------------------------------------------------------------
-- Setoran & kehadiran: format profesional (menggantikan versi lama).
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_setoran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_jenis_label text; v_rincian text;
begin
  v_jenis_label := case new.jenis
    when 'BC' then 'Membaca sebelum menghafal'
    when 'BR' then 'Menambah hafalan baru'
    when 'TS' then 'Tes hafalan baru'
    when 'LM' then 'Mengulang hafalan lama'
    else new.jenis::text end;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal_masehi) || chr(10) ||
    '📖 *Jenis setoran:* ' || v_jenis_label || chr(10) ||
    '🕌 *Surat:* ' || new.surat || ' ayat ' || new.ayat_dari || '-' || new.ayat_sampai ||
    ' (halaman ' || new.halaman || ')' ||
    case when new.nilai_huruf is not null
      then chr(10) || '✅ *Nilai:* ' ||
        case new.nilai_huruf when 'L' then 'Lancar' when 'U' then 'Ulang' else new.nilai_huruf end
      else '' end ||
    case when coalesce(trim(new.tugas_berikutnya), '') <> ''
      then chr(10) || '📌 *Tugas berikutnya:* ' || trim(new.tugas_berikutnya)
      else '' end ||
    chr(10) || '🕌 *Penyimak:* ' || public.wa_nama_profil(new.penyimak_id) ||
    chr(10) || '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'setoran', new.id, '📖 Laporan Setoran Hafalan', v_rincian);
  return new;
end;
$$;

create or replace function public.antrekan_whatsapp_kehadiran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_sesi_label text; v_status_label text; v_rincian text;
begin
  v_sesi_label := case new.sesi_jenis
    when 'hifzh' then 'Hifzh' when 'diniyyah' then 'Diniyyah'
    when 'olahraga' then 'Olahraga' else new.sesi_jenis::text end;
  v_status_label := case new.status::text
    when 'hadir' then 'Hadir ✅' when 'telat' then 'Hadir terlambat'
    when 'sakit' then 'Sakit' when 'izin' then 'Izin'
    when 'alpa' then 'Alpa (tanpa keterangan)' else new.status::text end;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal) || chr(10) ||
    '🕌 *Sesi:* ' || v_sesi_label || chr(10) ||
    '📌 *Status:* ' || v_status_label || chr(10) ||
    '🕌 *Dicatat oleh:* ' || public.wa_nama_profil(new.pengisi_id) || chr(10) ||
    '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'kehadiran', new.id, '📅 Laporan Kehadiran', v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Perizinan: pengajuan (insert) + perubahan status (update).
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_perizinan()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_jenis_label text; v_status_label text; v_rincian text; v_judul text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  v_jenis_label := case new.jenis
    when 'pulang' then 'Pulang' when 'keluar' then 'Keluar pondok'
    when 'berobat' then 'Berobat' else new.jenis end;
  v_status_label := case new.status
    when 'menunggu' then 'Menunggu persetujuan'
    when 'perlu_perbaikan' then 'Perlu perbaikan'
    when 'disetujui' then 'Disetujui ✅'
    when 'ditolak' then 'Ditolak'
    when 'dibatalkan' then 'Dibatalkan'
    when 'sedang_izin' then 'Sedang izin (sudah keluar)'
    when 'sudah_kembali' then 'Sudah kembali ke pondok ✅'
    else new.status end;
  v_judul := case when tg_op = 'INSERT'
    then '📌 Pengajuan Perizinan' else '📌 Kabar Perizinan' end;
  v_rincian :=
    '📌 *Jenis izin:* ' || v_jenis_label || chr(10) ||
    '✅ *Status:* ' || v_status_label || chr(10) ||
    '📅 *Rencana keluar:* ' || public.wa_tanggal_waktu(new.rencana_keluar) || chr(10) ||
    '📅 *Rencana kembali:* ' || public.wa_tanggal_waktu(new.rencana_kembali) || chr(10) ||
    '🕌 *Tujuan:* ' || new.tujuan || chr(10) ||
    '*Alasan:* ' || new.alasan || chr(10) ||
    '*Penjemput:* ' || new.penjemput || ' (' || new.hubungan || ')' || chr(10) ||
    '*Pengaju:* ' || new.pengaju_nama || chr(10) ||
    '_Diperbarui ' || public.wa_hari_tanggal_waktu(new.updated_at) || '_' ||
    case when coalesce(trim(new.catatan_petugas), '') <> ''
      then chr(10) || '*Catatan petugas:* ' || trim(new.catatan_petugas) else '' end;
  perform public.wa_kirim_santri(new.santri_id, 'perizinan',
    md5(new.id::text || ':' || new.status || ':' || new.revisi::text)::uuid,
    v_judul, v_rincian);
  return new;
end;
$$;
drop trigger if exists perizinan_antre_whatsapp on public.perizinan_santri;
create trigger perizinan_antre_whatsapp
  after insert or update of status on public.perizinan_santri
  for each row execute function public.antrekan_whatsapp_perizinan();

-- ---------------------------------------------------------------------
-- Penilaian harian diniyyah (insert + perubahan nilai).
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_penilaian()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_rincian text;
begin
  if tg_op = 'UPDATE' and new.nilai = old.nilai and new.mapel = old.mapel then
    return new;
  end if;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal) || chr(10) ||
    '📖 *Mata pelajaran:* ' || new.mapel || chr(10) ||
    '✅ *Nilai:* ' || trim(to_char(new.nilai, 'FM999990.99')) || chr(10) ||
    '🕌 *Guru pencatat:* ' || public.wa_nama_profil(new.pengisi_id) || chr(10) ||
    '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'penilaian',
    md5(new.id::text || ':' || new.nilai::text)::uuid, '📖 Laporan Penilaian Pelajaran', v_rincian);
  return new;
end;
$$;
drop trigger if exists penilaian_antre_whatsapp on public.diniyyah_nilai_harian;
create trigger penilaian_antre_whatsapp
  after insert or update of nilai, mapel on public.diniyyah_nilai_harian
  for each row execute function public.antrekan_whatsapp_penilaian();

-- ---------------------------------------------------------------------
-- Ujian diniyyah & ujian hifzh.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_ujian_diniyyah()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_semester text; v_rincian text;
begin
  if tg_op = 'UPDATE' and new.nilai = old.nilai then return new; end if;
  select nama into v_semester from public.semester where id = new.semester_id;
  v_rincian :=
    '📅 *Semester:* ' || coalesce(v_semester, '-') || chr(10) ||
    '📖 *Mata pelajaran:* ' || new.mapel || chr(10) ||
    '✅ *Nilai ujian:* ' || trim(to_char(new.nilai, 'FM999990.99')) || chr(10) ||
    '🕌 *Guru pencatat:* ' || public.wa_nama_profil(new.pengisi_id) || chr(10) ||
    '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'ujian_diniyyah',
    md5(new.id::text || ':' || new.nilai::text)::uuid, '📖 Laporan Ujian Diniyyah', v_rincian);
  return new;
end;
$$;
drop trigger if exists ujian_diniyyah_antre_whatsapp on public.diniyyah_ujian;
create trigger ujian_diniyyah_antre_whatsapp
  after insert or update of nilai on public.diniyyah_ujian
  for each row execute function public.antrekan_whatsapp_ujian_diniyyah();

create or replace function public.antrekan_whatsapp_ujian_hifzh()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_semester text; v_hasil text; v_rincian text;
begin
  if tg_op = 'UPDATE' and new.hasil is not distinct from old.hasil then return new; end if;
  select nama into v_semester from public.semester where id = new.semester_id;
  v_hasil := case new.hasil
    when 'M' then 'Mutqin' when 'BS' then 'Baik Sekali' when 'B' then 'Baik'
    when 'C' then 'Cukup' when 'K' then 'Kurang' when 'G' then 'Goncang'
    else coalesce(new.hasil, '-') end;
  v_rincian :=
    '📅 *Semester:* ' || coalesce(v_semester, '-') || chr(10) ||
    '📖 *Juz:* ' || new.juz || ' (halaman ' || new.halaman || ')' || chr(10) ||
    '✅ *Hasil:* ' || v_hasil || chr(10) ||
    '🕌 *Penguji:* ' || public.wa_nama_profil(new.penguji_id) || chr(10) ||
    '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'ujian_hifzh',
    md5(new.id::text || ':' || coalesce(new.hasil, ''))::uuid, '🕌 Laporan Ujian Hifzh', v_rincian);
  return new;
end;
$$;
drop trigger if exists ujian_hifzh_antre_whatsapp on public.hifzh_ujian;
create trigger ujian_hifzh_antre_whatsapp
  after insert or update of hasil on public.hifzh_ujian
  for each row execute function public.antrekan_whatsapp_ujian_hifzh();

-- ---------------------------------------------------------------------
-- Tagihan terbit + pembayaran (diajukan/keputusan) dengan sisa.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_tagihan()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_jenis_label text; v_rincian text;
begin
  if new.status <> 'aktif' then return new; end if;
  v_jenis_label := case new.jenis
    when 'spp' then 'SPP' when 'daftar_ulang' then 'Daftar ulang'
    when 'seragam' then 'Seragam' when 'kegiatan' then 'Kegiatan'
    else 'Lainnya' end;
  v_rincian :=
    '💳 *Tagihan:* ' || new.judul || ' (' || v_jenis_label || ')' || chr(10) ||
    '📅 *Periode:* ' || public.wa_bulan_tahun(new.periode) || chr(10) ||
    '💳 *Nominal:* ' || public.wa_rupiah(new.nominal) || chr(10) ||
    '📌 *Jatuh tempo:* ' || public.tanggal_indonesia(new.jatuh_tempo) ||
    case when coalesce(trim(new.catatan), '') <> ''
      then chr(10) || '*Catatan:* ' || trim(new.catatan) else '' end ||
    chr(10) || '_Diterbitkan ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'tagihan', new.id, '💳 Tagihan Baru', v_rincian);
  return new;
end;
$$;
drop trigger if exists tagihan_antre_whatsapp on public.tagihan_santri;
create trigger tagihan_antre_whatsapp
  after insert on public.tagihan_santri
  for each row execute function public.antrekan_whatsapp_tagihan();

create or replace function public.antrekan_whatsapp_pembayaran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_tagihan public.tagihan_santri;
  v_terbayar bigint; v_sisa bigint; v_status_label text; v_rincian text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into v_tagihan from public.tagihan_santri where id = new.tagihan_id;
  if not found then return new; end if;
  select coalesce(sum(nominal), 0) into v_terbayar
    from public.pembayaran_santri
    where tagihan_id = new.tagihan_id and status = 'diterima';
  v_sisa := greatest(v_tagihan.nominal - v_terbayar, 0);
  v_status_label := case new.status
    when 'menunggu' then 'Menunggu verifikasi'
    when 'diterima' then 'Diterima ✅'
    when 'ditolak' then 'Ditolak'
    when 'dibatalkan' then 'Dibatalkan'
    else new.status end;
  v_rincian :=
    '💳 *Tagihan:* ' || v_tagihan.judul || ' (' ||
      public.wa_bulan_tahun(v_tagihan.periode) || ')' || chr(10) ||
    '💳 *Nominal pembayaran:* ' || public.wa_rupiah(new.nominal) || chr(10) ||
    '📅 *Tanggal bayar:* ' || public.tanggal_indonesia(new.tanggal_bayar) || chr(10) ||
    '*Metode:* ' || case new.metode when 'transfer' then 'Transfer' else 'Tunai' end || chr(10) ||
    '✅ *Status:* ' || v_status_label || chr(10) ||
    case when v_sisa = 0
      then '🌙 *Tagihan ini sudah lunas.*'
      else '📌 *Sisa tagihan:* ' || public.wa_rupiah(v_sisa) end ||
    chr(10) || '*Pengirim:* ' || new.pengirim ||
    case when new.pemeriksa_nama is not null
      then chr(10) || '*Pemeriksa:* ' || new.pemeriksa_nama else '' end ||
    case when coalesce(trim(new.catatan_verifikasi), '') <> ''
      then chr(10) || '*Catatan verifikasi:* ' || trim(new.catatan_verifikasi) else '' end ||
    chr(10) || '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(v_tagihan.santri_id, 'pembayaran',
    md5(new.id::text || ':' || new.status)::uuid, '💳 Kabar Pembayaran', v_rincian);
  return new;
end;
$$;
drop trigger if exists pembayaran_antre_whatsapp on public.pembayaran_santri;
create trigger pembayaran_antre_whatsapp
  after insert or update of status on public.pembayaran_santri
  for each row execute function public.antrekan_whatsapp_pembayaran();

-- ---------------------------------------------------------------------
-- Catatan musyrif.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_catatan()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_kategori text; v_rincian text;
begin
  v_kategori := case new.kategori::text
    when 'akhlaq' then 'Akhlaq' when 'adab' then 'Adab'
    when 'ibadah_shalat' then 'Ibadah shalat' else 'Lainnya' end;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal) || chr(10) ||
    '📌 *Kategori:* ' || v_kategori || chr(10) ||
    '*Catatan:* ' || new.isi || chr(10) ||
    '_Oleh ' || new.pelapor_nama || ', dicatat ' ||
    public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'catatan', new.id, '🌙 Catatan Musyrif', v_rincian);
  return new;
end;
$$;
drop trigger if exists catatan_antre_whatsapp on public.catatan_musyrif;
create trigger catatan_antre_whatsapp
  after insert on public.catatan_musyrif
  for each row execute function public.antrekan_whatsapp_catatan();

-- ---------------------------------------------------------------------
-- Kesehatan: catatan baru + perubahan status.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_kesehatan()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_status_label text; v_rincian text;
begin
  if new.dihapus_pada is not null then return new; end if;
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  v_status_label := case new.status
    when 'dipantau' then 'Dipantau di pondok'
    when 'dirujuk' then 'Dirujuk berobat'
    when 'pulih' then 'Sudah pulih ✅'
    else new.status end;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal) || chr(10) ||
    '📌 *Status:* ' || v_status_label || chr(10) ||
    '*Keluhan:* ' || new.keluhan ||
    case when coalesce(trim(new.tindakan), '') <> ''
      then chr(10) || '*Tindakan:* ' || trim(new.tindakan) else '' end ||
    case when coalesce(trim(new.rujukan), '') <> ''
      then chr(10) || '*Rujukan:* ' || trim(new.rujukan) else '' end || chr(10) ||
    '_Petugas: ' || new.petugas_nama || ', diperbarui ' ||
    public.wa_hari_tanggal_waktu(new.updated_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'kesehatan',
    md5(new.id::text || ':' || new.status || ':' || new.revisi::text)::uuid, '🌙 Kabar Kesehatan', v_rincian);
  return new;
end;
$$;
drop trigger if exists kesehatan_antre_whatsapp on public.kesehatan_santri;
create trigger kesehatan_antre_whatsapp
  after insert or update of status on public.kesehatan_santri
  for each row execute function public.antrekan_whatsapp_kesehatan();

-- ---------------------------------------------------------------------
-- Kehadiran olahraga.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_olahraga()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_tanggal date; v_kegiatan text; v_pengisi uuid;
  v_status_label text; v_rincian text;
begin
  select tanggal, kegiatan, pengisi_id into v_tanggal, v_kegiatan, v_pengisi
    from public.olahraga_sesi where id = new.olahraga_sesi_id;
  v_status_label := case new.status::text
    when 'hadir' then 'Hadir ✅' when 'telat' then 'Hadir terlambat'
    when 'sakit' then 'Sakit' when 'izin' then 'Izin'
    when 'alpa' then 'Alpa (tanpa keterangan)' else new.status::text end;
  v_rincian :=
    '📅 *Tanggal:* ' || public.tanggal_indonesia(coalesce(v_tanggal, current_date)) || chr(10) ||
    '📌 *Kegiatan:* ' || coalesce(v_kegiatan, 'Olahraga') || chr(10) ||
    '✅ *Status:* ' || v_status_label || chr(10) ||
    '🕌 *Dicatat oleh:* ' || public.wa_nama_profil(v_pengisi) || chr(10) ||
    '_Dicatat ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'olahraga', new.id, '📅 Laporan Kehadiran Olahraga', v_rincian);
  return new;
end;
$$;
drop trigger if exists olahraga_antre_whatsapp on public.olahraga_kehadiran;
create trigger olahraga_antre_whatsapp
  after insert on public.olahraga_kehadiran
  for each row execute function public.antrekan_whatsapp_olahraga();

-- ---------------------------------------------------------------------
-- Informasi pondok terbit: siaran ke wali bernomor sesuai sasaran.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_informasi()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_rincian text;
begin
  if new.status <> 'terbit' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'terbit' then return new; end if;
  if not public.wa_aktif() then return new; end if;
  if new.sasaran = 'peran' and new.sasaran_peran <> 'wali' then return new; end if;
  if new.sasaran = 'pengguna' then return new; end if;
  v_rincian :=
    '📌 *Kategori:* ' || new.kategori || chr(10) ||
    '📅 *Tanggal:* ' || public.tanggal_indonesia(new.tanggal) || chr(10) || chr(10) ||
    left(new.isi, 800) ||
    case when char_length(new.isi) > 800 then '…' else '' end;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select distinct ws.profile_id,
    case when new.sasaran = 'santri' then ws.santri_id else null end,
    'informasi', new.id, ww.nomor,
    public.wa_bungkus('🕌 Informasi Pondok: ' || new.judul,
      case when new.sasaran = 'santri'
        then public.wa_nama_santri(ws.santri_id) else null end,
      v_rincian, pr.nama)
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where (new.sasaran in ('semua', 'peran'))
     or (new.sasaran = 'kelas' and s.kelas_id = new.sasaran_id)
     or (new.sasaran = 'santri' and ws.santri_id = new.sasaran_id)
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
  return new;
end;
$$;
drop trigger if exists informasi_antre_whatsapp on public.informasi_pondok;
create trigger informasi_antre_whatsapp
  after insert or update of status on public.informasi_pondok
  for each row execute function public.antrekan_whatsapp_informasi();

-- ---------------------------------------------------------------------
-- Kalender pondok baru: siaran ke wali bernomor (kelas bila ditentukan).
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_kalender()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_rincian text; v_jenis_label text;
begin
  if new.dihapus_pada is not null then return new; end if;
  if not public.wa_aktif() then return new; end if;
  v_jenis_label := case new.jenis
    when 'akademik' then 'Akademik' when 'kegiatan' then 'Kegiatan'
    when 'libur' then 'Libur' when 'kunjungan' then 'Kunjungan'
    else 'Lainnya' end;
  v_rincian :=
    '📌 *Jenis:* ' || v_jenis_label || chr(10) ||
    '📅 *Mulai:* ' || public.wa_tanggal_waktu(new.mulai) || chr(10) ||
    '📅 *Selesai:* ' || public.wa_tanggal_waktu(new.selesai) ||
    case when coalesce(trim(new.lokasi), '') <> ''
      then chr(10) || '🕌 *Lokasi:* ' || trim(new.lokasi) else '' end ||
    case when coalesce(trim(new.deskripsi), '') <> ''
      then chr(10) || chr(10) || left(trim(new.deskripsi), 800) else '' end;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select distinct ws.profile_id, null, 'kalender', new.id, ww.nomor,
    public.wa_bungkus('📅 Agenda Pondok: ' || new.judul, null, v_rincian, pr.nama)
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where new.kelas_id is null or s.kelas_id = new.kelas_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
  return new;
end;
$$;
drop trigger if exists kalender_antre_whatsapp on public.kalender_pondok;
create trigger kalender_antre_whatsapp
  after insert on public.kalender_pondok
  for each row execute function public.antrekan_whatsapp_kalender();

-- ---------------------------------------------------------------------
-- Rekap keseluruhan per santri untuk rentang tanggal.
-- Dipanggil admin dari Panel Admin; menghormati saklar.
-- p_santri_id null = semua santri aktif yang walinya bernomor.
-- Mengembalikan jumlah pesan yang diantrekan.
-- ---------------------------------------------------------------------
create or replace function public.hitung_penerima_rekap_whatsapp(
  p_santri_id uuid default null)
returns integer language sql stable security definer set search_path = public
as $$
  select count(*)::int
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where (p_santri_id is null and s.status_aktif)
     or ws.santri_id = p_santri_id;
$$;

create or replace function public.kirim_rekap_whatsapp(
  p_mulai date, p_selesai date, p_santri_id uuid default null)
returns integer language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_jumlah integer := 0;
  v_rincian text;
  v_baris text;
begin
  if auth.uid() is not null and not public.apakah_admin() then
    raise exception 'Hanya admin yang dapat mengirim rekap WhatsApp.';
  end if;
  if p_selesai < p_mulai then
    raise exception 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  end if;
  if not public.wa_aktif() then
    raise exception 'Saklar laporan WhatsApp sedang mati. Nyalakan dulu di Panel Admin.';
  end if;

  for r in
    select s.id as santri_id, s.nama, ws.profile_id, ww.nomor, pr.nama as nama_wali
    from public.wali_santri ws
    join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
    join public.santri s on s.id = ws.santri_id
    join public.profiles pr on pr.id = ws.profile_id
    where (p_santri_id is null and s.status_aktif)
       or ws.santri_id = p_santri_id
  loop
    v_rincian :=
      '📅 *Periode:* ' || public.tanggal_indonesia(p_mulai) ||
      ' s.d. ' || public.tanggal_indonesia(p_selesai);

    -- Setoran hifzh
    select '📖 *Setoran hafalan:* ' || count(*) || ' kali' ||
      case when count(*) > 0 then
        ' (lancar ' || count(*) filter (where nilai_huruf = 'L') ||
        ', ulang ' || count(*) filter (where nilai_huruf = 'U') || ')'
      else '' end
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;
    select '🕌 *Setoran terakhir:* ' || surat || ' ayat ' || ayat_dari || '-' ||
      ayat_sampai || ' (' || public.tanggal_indonesia(tanggal_masehi) || ')'
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai
    order by tanggal_masehi desc, created_at desc limit 1;
    if v_baris is not null then
      v_rincian := v_rincian || chr(10) || v_baris;
    end if;

    -- Kehadiran per status
    select '✅ *Kehadiran:* hadir ' || count(*) filter (where status::text = 'hadir') ||
      ', telat ' || count(*) filter (where status::text = 'telat') ||
      ', sakit ' || count(*) filter (where status::text = 'sakit') ||
      ', izin ' || count(*) filter (where status::text = 'izin') ||
      ', alpa ' || count(*) filter (where status::text = 'alpa')
    into v_baris
    from public.kehadiran
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Penilaian pelajaran
    select '📖 *Penilaian pelajaran:* ' || count(*) || ' nilai' ||
      case when count(*) > 0 then
        ', rata-rata ' || trim(to_char(avg(nilai), 'FM999990.99'))
      else '' end
    into v_baris
    from public.diniyyah_nilai_harian
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Perizinan
    select '📌 *Perizinan:* ' || count(*) || ' pengajuan' ||
      case when count(*) > 0 then
        ' (disetujui ' || count(*) filter (where status in ('disetujui','sedang_izin','sudah_kembali')) ||
        ', menunggu ' || count(*) filter (where status = 'menunggu') || ')'
      else '' end
    into v_baris
    from public.perizinan_santri
    where santri_id = r.santri_id
      and (rencana_keluar at time zone 'Asia/Jakarta')::date between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Kesehatan & catatan musyrif
    select '🌙 *Kesehatan:* ' || count(*) || ' catatan' ||
      case when count(*) > 0 then
        ' (pulih ' || count(*) filter (where status = 'pulih') || ')'
      else '' end
    into v_baris
    from public.kesehatan_santri
    where santri_id = r.santri_id and dihapus_pada is null
      and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    select '🌙 *Catatan musyrif:* ' || count(*) || ' catatan'
    into v_baris
    from public.catatan_musyrif
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Tagihan SPP periode berjalan (semua tagihan aktif s.d. selesai)
    select '💳 *Tagihan:* ' ||
      case when count(*) = 0 then 'tidak ada tagihan aktif'
      else count(*) || ' tagihan, sisa belum terbayar ' ||
        public.wa_rupiah(coalesce(sum(sisa), 0)) ||
        case when coalesce(sum(sisa), 0) = 0 then ' (lunas ✅)' else '' end
      end
    into v_baris
    from (
      select t.id, greatest(t.nominal - coalesce((
        select sum(p.nominal) from public.pembayaran_santri p
        where p.tagihan_id = t.id and p.status = 'diterima'), 0), 0) as sisa
      from public.tagihan_santri t
      where t.santri_id = r.santri_id and t.status = 'aktif'
        and t.periode <= p_selesai
    ) x;
    v_rincian := v_rincian || chr(10) || v_baris;

    insert into public.antrean_whatsapp
      (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
    values (r.profile_id, r.santri_id, 'rekap', gen_random_uuid(), r.nomor,
      public.wa_bungkus('🌙 Laporan Rekap Keseluruhan', r.nama, v_rincian, r.nama_wali));
    v_jumlah := v_jumlah + 1;
  end loop;

  return v_jumlah;
end;
$$;

revoke all on function public.hitung_penerima_rekap_whatsapp(uuid) from public, anon;
revoke all on function public.kirim_rekap_whatsapp(date, date, uuid) from public, anon;
grant execute on function public.hitung_penerima_rekap_whatsapp(uuid) to authenticated, service_role;
grant execute on function public.kirim_rekap_whatsapp(date, date, uuid) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
