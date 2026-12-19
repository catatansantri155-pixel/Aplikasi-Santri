-- =====================================================================
-- 20261219190000_whatsapp_format_tebal_garis.sql
-- Penyempurnaan format notifikasi WhatsApp wali 19 Des 2026:
-- tebal-tipis, garis pemisah, kapital judul, mengikuti tiga
-- contoh user (kehadiran, Maqshof, bukti pembayaran). Pola:
--   Bismillah
--   Ykh. Wali Santri <NAMA SANTRI> - <NIS>,
--   Semoga senantiasa dalam lindungan Allah Subhanahu wa Ta'ala.
--   Kami ingin memberitahukan bahwa ... pada tanggal
--   <Hari>, <Hijriah> / <Masehi> adalah:
--   <rincian berlabel, emot hanya di baris rincian>
--   Demikian informasi ini kami sampaikan. ...
--   Baarakallahu fiikum...
-- Pembayaran diterima memakai format BUKTI PEMBAYARAN tersendiri
-- tanpa emot. Tanggal Hijriah hitungan tabular aritmetik
-- (epoch astronomis, cocok contoh user 07 Rajab 1448 =
-- 16 Desember 2026); bisa selisih sehari dari rukyat.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Tanggal Hijriah tabular.
-- ---------------------------------------------------------------------
create or replace function public.wa_hijriah(p_tanggal date, p_angka boolean default false)
returns text language plpgsql immutable
as $$
declare
  v_y int := extract(year from p_tanggal)::int;
  v_m int := extract(month from p_tanggal)::int;
  v_d int := extract(day from p_tanggal)::int;
  v_a int; v_y2 int; v_m2 int; v_jdn int; v_l int; v_n int; v_j int;
  v_bulan int; v_hari int; v_tahun int;
begin
  v_a := (14 - v_m) / 12;
  v_y2 := v_y + 4800 - v_a;
  v_m2 := v_m + 12 * v_a - 3;
  v_jdn := v_d + (153 * v_m2 + 2) / 5 + 365 * v_y2 + v_y2 / 4
    - v_y2 / 100 + v_y2 / 400 - 32045 + 1;
  v_l := v_jdn - 1948440 + 10632;
  v_n := (v_l - 1) / 10631;
  v_l := v_l - 10631 * v_n + 354;
  v_j := ((10985 - v_l) / 5316) * ((50 * v_l) / 17719)
    + (v_l / 5670) * ((43 * v_l) / 15238);
  v_l := v_l - ((30 - v_j) / 15) * ((17719 * v_j) / 50)
    - (v_j / 16) * ((15238 * v_j) / 43) + 29;
  v_bulan := (24 * v_l) / 709;
  v_hari := v_l - (709 * v_bulan) / 24;
  v_tahun := 30 * v_n + v_j - 30;
  if p_angka then
    return lpad(v_hari::text, 2, '0') || '/' || lpad(v_bulan::text, 2, '0')
      || '/' || v_tahun::text;
  end if;
  return lpad(v_hari::text, 2, '0') || ' ' ||
    (array['Muharram','Safar','Rabiul Awal','Rabiul Akhir','Jumadil Awal',
           'Jumadil Akhir','Rajab','Syaban','Ramadan','Syawal',
           'Zulkaidah','Zulhijah'])[v_bulan] || ' ' || v_tahun::text;
end;
$$;

/** "Rabu, 07 Rajab 1448 / 16 Desember 2026" */
create or replace function public.wa_tanggal_lengkap(p_tanggal date)
returns text language sql immutable
as $$
  select (array['Ahad','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])
      [extract(dow from p_tanggal)::int + 1] || ', ' ||
    public.wa_hijriah(p_tanggal) || ' / ' ||
    public.tanggal_indonesia(p_tanggal);
$$;

/** "NAMA SANTRI - NIS" atau nama saja bila NIS kosong. */
create or replace function public.wa_identitas_santri(p_santri_id uuid)
returns text language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select upper(nama) ||
       case when coalesce(trim(nis), '') <> '' then ' - ' || trim(nis) else '' end
     from public.santri where id = p_santri_id), 'SANTRI');
$$;

/** Bungkus pola contoh user: kepala kapital tebal, garis pemisah. */
create or replace function public.wa_bungkus_contoh(
  p_santri_id uuid, p_pengantar text, p_rincian text,
  p_nama_wali text default null, p_judul text default 'NOTIFIKASI')
returns text language sql stable security definer set search_path = public
as $$
  select
    '*BISMILLAH*' || chr(10) ||
    '*MINHAJUS SUNNAH MAGELANG*' || chr(10) ||
    '----------------------------' || chr(10) ||
    '*' || upper(p_judul) || '*' || chr(10) ||
    '----------------------------' || chr(10) || chr(10) ||
    case when p_santri_id is not null
      then 'Ykh. Wali Santri *' || public.wa_identitas_santri(p_santri_id) || '*,'
      else 'Ykh. Wali Santri,' end || chr(10) ||
    case when coalesce(trim(p_nama_wali), '') <> ''
      then 'Bapak/Ibu *' || trim(p_nama_wali) || '*,' || chr(10)
      else '' end ||
    '_Semoga senantiasa dalam lindungan Allah Subhanahu wa Ta''ala._' ||
    chr(10) || chr(10) ||
    'Kami ingin memberitahukan bahwa ' || p_pengantar || ' adalah:' ||
    chr(10) || chr(10) ||
    '----------------------------' || chr(10) ||
    p_rincian || chr(10) ||
    '----------------------------' || chr(10) || chr(10) ||
    'Demikian informasi ini kami sampaikan. Semoga Allah Subhanahu wa ' ||
    'Ta''ala memberikan kemudahan dan keberkahan kepada Ananda dalam ' ||
    'menuntut ilmu syar''i.' || chr(10) || chr(10) ||
    '*Baarakallahu fiikum...*' || chr(10) ||
    '_Pesan otomatis dari Aplikasi Monitoring Santri Minhajus Sunnah Magelang._';
$$;

/**
 * Antrekan pesan pola contoh untuk semua wali bernomor satu santri.
 * p_judul kini berisi kalimat pengantar sesudah
 * "Kami ingin memberitahukan bahwa ... adalah:".
 */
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
    public.wa_bungkus_contoh(p_santri_id, p_judul, p_rincian, pr.nama,
      case p_jenis
        when 'setoran' then 'LAPORAN SETORAN HAFALAN'
        when 'kehadiran' then 'NOTIFIKASI KEHADIRAN'
        when 'perizinan' then 'NOTIFIKASI PERIZINAN'
        when 'penilaian' then 'LAPORAN PENILAIAN PELAJARAN'
        when 'ujian_diniyyah' then 'LAPORAN UJIAN DINIYYAH'
        when 'ujian_hifzh' then 'LAPORAN UJIAN HIFZH'
        when 'tagihan' then 'NOTIFIKASI TAGIHAN'
        when 'pembayaran' then 'KABAR PEMBAYARAN'
        when 'catatan' then 'CATATAN MUSYRIF'
        when 'kesehatan' then 'KABAR KESEHATAN'
        when 'olahraga' then 'NOTIFIKASI KEHADIRAN OLAHRAGA'
        else 'NOTIFIKASI' end)
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  where ws.santri_id = p_santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
end;
$$;

/** Antrekan isi apa adanya (bukti pembayaran). */
create or replace function public.wa_kirim_santri_mentah(
  p_santri_id uuid, p_jenis text, p_sumber_id uuid, p_isi text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.wa_aktif() then return; end if;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select ws.profile_id, p_santri_id, p_jenis, p_sumber_id, ww.nomor, p_isi
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  where ws.santri_id = p_santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------
-- Setoran hafalan.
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
    '*Jenis Setoran:* ' || v_jenis_label || chr(10) ||
    '*Surat:* ' || new.surat || ' ayat ' || new.ayat_dari || '-' || new.ayat_sampai ||
    ' (halaman ' || new.halaman || ')' ||
    case when new.nilai_huruf is not null
      then chr(10) || '✅ *Nilai:* *' ||
        case new.nilai_huruf when 'L' then 'Lancar' when 'U' then 'Ulang' else new.nilai_huruf end || '*'
      else '' end ||
    case when coalesce(trim(new.tugas_berikutnya), '') <> ''
      then chr(10) || '*Tugas Berikutnya:* ' || trim(new.tugas_berikutnya)
      else '' end ||
    chr(10) || '_Penyimak: ' || public.wa_nama_profil(new.penyimak_id) || '_' ||
    chr(10) || '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'setoran', new.id,
    'setoran hafalan ananda pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal_masehi), v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Kehadiran.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_kehadiran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_sesi_label text; v_status_label text; v_rincian text;
begin
  v_sesi_label := case new.sesi_jenis
    when 'hifzh' then 'Hifzh' when 'diniyyah' then 'Diniyyah'
    when 'olahraga' then 'Olahraga' else new.sesi_jenis::text end;
  v_status_label := case new.status::text
    when 'hadir' then 'Hadir' when 'telat' then 'Hadir terlambat'
    when 'sakit' then 'Sakit' when 'izin' then 'Izin'
    when 'alpa' then 'Alpa (tanpa keterangan)' else new.status::text end;
  v_rincian :=
    '✅ *Status Kehadiran:* *' || v_status_label || '*' || chr(10) ||
    '*Sesi:* ' || v_sesi_label || chr(10) ||
    '📚 *Topik:* -' || chr(10) ||
    '📝 *Ringkasan Materi:* -' || chr(10) ||
    '_Dicatat oleh: ' || public.wa_nama_profil(new.pengisi_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'kehadiran', new.id,
    'kehadiran ananda dalam sesi ' || v_sesi_label || ' pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal), v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Perizinan.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_perizinan()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_jenis_label text; v_status_label text; v_rincian text; v_pengantar text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  v_jenis_label := case new.jenis
    when 'pulang' then 'Pulang' when 'keluar' then 'Keluar pondok'
    when 'berobat' then 'Berobat' else new.jenis end;
  v_status_label := case new.status
    when 'menunggu' then 'Menunggu persetujuan'
    when 'perlu_perbaikan' then 'Perlu perbaikan'
    when 'disetujui' then 'Disetujui'
    when 'ditolak' then 'Ditolak'
    when 'dibatalkan' then 'Dibatalkan'
    when 'sedang_izin' then 'Sedang izin (sudah keluar)'
    when 'sudah_kembali' then 'Sudah kembali ke pondok'
    else new.status end;
  v_pengantar := case when tg_op = 'INSERT'
    then 'pengajuan perizinan ananda pada tanggal ' ||
      public.wa_tanggal_lengkap((new.created_at at time zone 'Asia/Jakarta')::date)
    else 'kabar perizinan ananda pada tanggal ' ||
      public.wa_tanggal_lengkap((new.updated_at at time zone 'Asia/Jakarta')::date) end;
  v_rincian :=
    '*Jenis Izin:* ' || v_jenis_label || chr(10) ||
    '✅ *Status:* *' || v_status_label || '*' || chr(10) ||
    '*Rencana Keluar:* ' || public.wa_tanggal_waktu(new.rencana_keluar) || chr(10) ||
    '*Rencana Kembali:* ' || public.wa_tanggal_waktu(new.rencana_kembali) || chr(10) ||
    '*Tujuan:* ' || new.tujuan || chr(10) ||
    '*Alasan:* ' || new.alasan || chr(10) ||
    '*Penjemput:* ' || new.penjemput || ' (' || new.hubungan || ')' || chr(10) ||
    '*Pengaju:* ' || new.pengaju_nama || chr(10) ||
    '_Diperbarui: ' || public.wa_hari_tanggal_waktu(new.updated_at) || '_' ||
    case when coalesce(trim(new.catatan_petugas), '') <> ''
      then chr(10) || '📝 *Catatan Petugas:* ' || trim(new.catatan_petugas) else '' end;
  perform public.wa_kirim_santri(new.santri_id, 'perizinan',
    md5(new.id::text || ':' || new.status || ':' || new.revisi::text)::uuid,
    v_pengantar, v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Penilaian harian diniyyah.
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
    '✅ *Nilai:* *' || trim(to_char(new.nilai, 'FM999990.99')) || '*' || chr(10) ||
    '📚 *Topik:* -' || chr(10) ||
    '📝 *Ringkasan Materi:* -' || chr(10) ||
    '_Guru Pencatat: ' || public.wa_nama_profil(new.pengisi_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'penilaian',
    md5(new.id::text || ':' || new.nilai::text)::uuid,
    'penilaian ananda dalam mata pelajaran ' || new.mapel || ' pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal), v_rincian);
  return new;
end;
$$;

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
    '*Semester:* ' || coalesce(v_semester, '-') || chr(10) ||
    '✅ *Nilai Ujian:* *' || trim(to_char(new.nilai, 'FM999990.99')) || '*' || chr(10) ||
    '📚 *Topik:* -' || chr(10) ||
    '📝 *Ringkasan Materi:* -' || chr(10) ||
    '_Guru Pencatat: ' || public.wa_nama_profil(new.pengisi_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'ujian_diniyyah',
    md5(new.id::text || ':' || new.nilai::text)::uuid,
    'hasil ujian diniyyah ananda dalam mata pelajaran ' || new.mapel ||
      ' pada tanggal ' ||
      public.wa_tanggal_lengkap((new.created_at at time zone 'Asia/Jakarta')::date),
    v_rincian);
  return new;
end;
$$;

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
    '*Semester:* ' || coalesce(v_semester, '-') || chr(10) ||
    '*Juz:* ' || new.juz || ' (halaman ' || new.halaman || ')' || chr(10) ||
    '✅ *Hasil:* *' || v_hasil || '*' || chr(10) ||
    '_Penguji: ' || public.wa_nama_profil(new.penguji_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'ujian_hifzh',
    md5(new.id::text || ':' || coalesce(new.hasil, ''))::uuid,
    'hasil ujian hifzh ananda pada tanggal ' ||
      public.wa_tanggal_lengkap((new.created_at at time zone 'Asia/Jakarta')::date),
    v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Tagihan baru: pola contoh pertama.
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
    '*Tagihan:* ' || new.judul || ' (' || v_jenis_label || ')' || chr(10) ||
    '*Periode:* ' || public.wa_bulan_tahun(new.periode) || chr(10) ||
    '*Nominal:* *' || public.wa_rupiah(new.nominal) || '*' || chr(10) ||
    '*Jatuh Tempo:* ' || public.wa_tanggal_lengkap(new.jatuh_tempo) ||
    case when coalesce(trim(new.catatan), '') <> ''
      then chr(10) || '📝 *Catatan:* ' || trim(new.catatan) else '' end ||
    chr(10) || '_Diterbitkan: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'tagihan', new.id,
    'tagihan ananda periode ' || public.wa_bulan_tahun(new.periode) ||
      ' yang diterbitkan pada tanggal ' ||
      public.wa_tanggal_lengkap((new.created_at at time zone 'Asia/Jakarta')::date),
    v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Pembayaran: diterima = BUKTI PEMBAYARAN tanpa emot;
-- status lain = pola contoh pertama.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_pembayaran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_tagihan public.tagihan_santri;
  v_terbayar bigint; v_sisa bigint; v_status_label text;
  v_rincian text; v_isi text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select * into v_tagihan from public.tagihan_santri where id = new.tagihan_id;
  if not found then return new; end if;
  select coalesce(sum(nominal), 0) into v_terbayar
    from public.pembayaran_santri
    where tagihan_id = new.tagihan_id and status = 'diterima';
  v_sisa := greatest(v_tagihan.nominal - v_terbayar, 0);

  if new.status = 'diterima' then
    v_isi :=
      '*BISMILLAH*' || chr(10) || '*MINHAJUS SUNNAH MAGELANG*' || chr(10) ||
      '--------------------------------' || chr(10) ||
      '*BUKTI PEMBAYARAN*' || chr(10) ||
      'a.n *' || public.wa_identitas_santri(v_tagihan.santri_id) || '*' || chr(10) ||
      '*ID Transaksi:* TX' || upper(substr(replace(new.id::text, '-', ''), 1, 12)) || chr(10) ||
      '*Tanggal:* ' || public.wa_hijriah(new.tanggal_bayar, true) || ' - ' ||
        to_char(new.tanggal_bayar, 'DD/MM/YYYY') || chr(10) ||
      '*Sebesar:* *' || public.wa_rupiah(new.nominal) || '*' || chr(10) ||
      '*Rincian:*' || chr(10) ||
      '- ' || v_tagihan.judul || ' (' || public.wa_bulan_tahun(v_tagihan.periode) ||
        '): ' || public.wa_rupiah(new.nominal) || chr(10) ||
      case when v_sisa = 0
        then '- Sisa tagihan: ' || public.wa_rupiah(0) || ' (lunas)'
        else '- Sisa tagihan: ' || public.wa_rupiah(v_sisa) end || chr(10) ||
      '*Metode:* ' || case new.metode when 'transfer' then 'Transfer' else 'Tunai' end ||
      chr(10) || chr(10) ||
      'جَزَا كُمُ الله خَيْرًا' || chr(10) ||
      '_Petugas: ' || coalesce(new.pemeriksa_nama, new.pengirim) || '_' || chr(10) ||
      '--------------------------------' || chr(10) ||
      '*NB: Mohon simpan bukti notifikasi pembayaran ini*' || chr(10) ||
      '_Pesan otomatis dari Aplikasi Monitoring Santri Minhajus Sunnah Magelang._';
    perform public.wa_kirim_santri_mentah(v_tagihan.santri_id, 'pembayaran',
      md5(new.id::text || ':' || new.status)::uuid, v_isi);
    return new;
  end if;

  v_status_label := case new.status
    when 'menunggu' then 'Menunggu verifikasi'
    when 'ditolak' then 'Ditolak'
    when 'dibatalkan' then 'Dibatalkan'
    else new.status end;
  v_rincian :=
    '*Tagihan:* ' || v_tagihan.judul || ' (' ||
      public.wa_bulan_tahun(v_tagihan.periode) || ')' || chr(10) ||
    '*Nominal Pembayaran:* *' || public.wa_rupiah(new.nominal) || '*' || chr(10) ||
    '*Tanggal Bayar:* ' || public.wa_tanggal_lengkap(new.tanggal_bayar) || chr(10) ||
    '*Metode:* ' || case new.metode when 'transfer' then 'Transfer' else 'Tunai' end || chr(10) ||
    '✅ *Status:* *' || v_status_label || '*' || chr(10) ||
    case when v_sisa = 0
      then 'Tagihan ini sudah lunas.'
      else '*Sisa Tagihan:* *' || public.wa_rupiah(v_sisa) || '*' end ||
    chr(10) || '*Pengirim:* ' || new.pengirim ||
    case when new.pemeriksa_nama is not null
      then chr(10) || '*Pemeriksa:* ' || new.pemeriksa_nama else '' end ||
    case when coalesce(trim(new.catatan_verifikasi), '') <> ''
      then chr(10) || '📝 *Catatan Verifikasi:* ' || trim(new.catatan_verifikasi) else '' end ||
    chr(10) || '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(v_tagihan.santri_id, 'pembayaran',
    md5(new.id::text || ':' || new.status)::uuid,
    'kabar pembayaran ananda pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal_bayar), v_rincian);
  return new;
end;
$$;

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
    '*Kategori:* ' || v_kategori || chr(10) ||
    '📝 *Catatan:* ' || new.isi || chr(10) ||
    '_Oleh: ' || new.pelapor_nama || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'catatan', new.id,
    'catatan musyrif untuk ananda pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal), v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Kesehatan.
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
    when 'pulih' then 'Sudah pulih'
    else new.status end;
  v_rincian :=
    '✅ *Status:* *' || v_status_label || '*' || chr(10) ||
    '*Keluhan:* ' || new.keluhan ||
    case when coalesce(trim(new.tindakan), '') <> ''
      then chr(10) || '*Tindakan:* ' || trim(new.tindakan) else '' end ||
    case when coalesce(trim(new.rujukan), '') <> ''
      then chr(10) || '*Rujukan:* ' || trim(new.rujukan) else '' end || chr(10) ||
    '_Petugas: ' || new.petugas_nama || '_' || chr(10) ||
    '_Diperbarui: ' || public.wa_hari_tanggal_waktu(new.updated_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'kesehatan',
    md5(new.id::text || ':' || new.status || ':' || new.revisi::text)::uuid,
    'kabar kesehatan ananda pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal), v_rincian);
  return new;
end;
$$;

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
    when 'hadir' then 'Hadir' when 'telat' then 'Hadir terlambat'
    when 'sakit' then 'Sakit' when 'izin' then 'Izin'
    when 'alpa' then 'Alpa (tanpa keterangan)' else new.status::text end;
  v_rincian :=
    '✅ *Status Kehadiran:* *' || v_status_label || '*' || chr(10) ||
    '*Kegiatan:* ' || coalesce(v_kegiatan, 'Olahraga') || chr(10) ||
    '_Dicatat oleh: ' || public.wa_nama_profil(v_pengisi) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'olahraga', new.id,
    'kehadiran ananda dalam kegiatan ' || coalesce(v_kegiatan, 'olahraga') ||
      ' pada tanggal ' ||
      public.wa_tanggal_lengkap(coalesce(v_tanggal, current_date)), v_rincian);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Informasi pondok terbit.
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
    '*Kategori:* ' || new.kategori || chr(10) || chr(10) ||
    left(new.isi, 800) ||
    case when char_length(new.isi) > 800 then '…' else '' end;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select distinct ws.profile_id,
    case when new.sasaran = 'santri' then ws.santri_id else null end,
    'informasi', new.id, ww.nomor,
    public.wa_bungkus_contoh(
      case when new.sasaran = 'santri' then ws.santri_id else null end,
      'informasi pondok "' || new.judul || '" pada tanggal ' ||
        public.wa_tanggal_lengkap(new.tanggal),
      v_rincian, pr.nama, 'INFORMASI PONDOK')
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where (new.sasaran in ('semua', 'peran'))
     or (new.sasaran = 'kelas' and s.kelas_id = new.sasaran_id)
     or (new.sasaran = 'santri' and ws.santri_id = new.santri_id)
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Kalender pondok baru.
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
    '*Jenis:* ' || v_jenis_label || chr(10) ||
    '*Mulai:* ' || public.wa_tanggal_waktu(new.mulai) || chr(10) ||
    '*Selesai:* ' || public.wa_tanggal_waktu(new.selesai) ||
    case when coalesce(trim(new.lokasi), '') <> ''
      then chr(10) || '*Lokasi:* ' || trim(new.lokasi) else '' end ||
    case when coalesce(trim(new.deskripsi), '') <> ''
      then chr(10) || chr(10) || left(trim(new.deskripsi), 800) else '' end;
  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select distinct ws.profile_id, null::uuid, 'kalender', new.id, ww.nomor,
    public.wa_bungkus_contoh(null,
      'agenda pondok "' || new.judul || '" pada tanggal ' ||
        public.wa_tanggal_lengkap((new.mulai at time zone 'Asia/Jakarta')::date),
      v_rincian, pr.nama, 'AGENDA PONDOK')
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where new.kelas_id is null or s.kelas_id = new.kelas_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Rekap keseluruhan: pola contoh, emot hanya baris kehadiran.
-- ---------------------------------------------------------------------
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
      '*Periode:* ' || public.tanggal_indonesia(p_mulai) ||
      ' s.d. ' || public.tanggal_indonesia(p_selesai);

    -- Setoran hifzh
    select '*Setoran Hafalan:* ' || count(*) || ' kali' ||
      case when count(*) > 0 then
        ' (lancar ' || count(*) filter (where nilai_huruf = 'L') ||
        ', ulang ' || count(*) filter (where nilai_huruf = 'U') || ')'
      else '' end
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;
    select '*Setoran Terakhir:* ' || surat || ' ayat ' || ayat_dari || '-' ||
      ayat_sampai || ' (' || public.tanggal_indonesia(tanggal_masehi) || ')'
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai
    order by tanggal_masehi desc, created_at desc limit 1;
    if v_baris is not null then
      v_rincian := v_rincian || chr(10) || v_baris;
    end if;

    -- Kehadiran per status
    select '✅ Kehadiran: hadir ' || count(*) filter (where status::text = 'hadir') ||
      ', telat ' || count(*) filter (where status::text = 'telat') ||
      ', sakit ' || count(*) filter (where status::text = 'sakit') ||
      ', izin ' || count(*) filter (where status::text = 'izin') ||
      ', alpa ' || count(*) filter (where status::text = 'alpa')
    into v_baris
    from public.kehadiran
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Penilaian pelajaran
    select '*Penilaian Pelajaran:* ' || count(*) || ' nilai' ||
      case when count(*) > 0 then
        ', rata-rata ' || trim(to_char(avg(nilai), 'FM999990.99'))
      else '' end
    into v_baris
    from public.diniyyah_nilai_harian
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Perizinan
    select '*Perizinan:* ' || count(*) || ' pengajuan' ||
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
    select '*Kesehatan:* ' || count(*) || ' catatan' ||
      case when count(*) > 0 then
        ' (pulih ' || count(*) filter (where status = 'pulih') || ')'
      else '' end
    into v_baris
    from public.kesehatan_santri
    where santri_id = r.santri_id and dihapus_pada is null
      and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    select '*Catatan Musyrif:* ' || count(*) || ' catatan'
    into v_baris
    from public.catatan_musyrif
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Tagihan SPP periode berjalan (semua tagihan aktif s.d. selesai)
    select '*Tagihan:* ' ||
      case when count(*) = 0 then 'tidak ada tagihan aktif'
      else count(*) || ' tagihan, sisa belum terbayar ' ||
        public.wa_rupiah(coalesce(sum(sisa), 0)) ||
        case when coalesce(sum(sisa), 0) = 0 then ' (lunas)' else '' end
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
      public.wa_bungkus_contoh(r.santri_id,
        'laporan rekap keseluruhan ananda periode ' ||
          public.tanggal_indonesia(p_mulai) || ' s.d. ' ||
          public.tanggal_indonesia(p_selesai), v_rincian, r.nama_wali,
        'LAPORAN REKAP KESELURUHAN'));
    v_jumlah := v_jumlah + 1;
  end loop;

  return v_jumlah;
end;
$$;


commit;

notify pgrst, 'reload schema';
