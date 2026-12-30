-- Setoran lintas surat; NULL mempertahankan arti seluruh catatan lama.
-- Daftar dan jumlah ayat mengikuti src/lib/surat.ts. Tidak mengubah RLS,
-- data lama, rumus nilai, pemicu, akses maupun pengaturan WhatsApp.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.hifzh_setoran add column surat_sampai text;
comment on column public.hifzh_setoran.surat_sampai is 'Surat akhir untuk rentang lintas surat; NULL berarti sama dengan surat awal.';
alter table public.hifzh_setoran drop constraint hifzh_setoran_check;
alter table public.hifzh_setoran add constraint hifzh_setoran_rentang_check check (
  ayat_sampai > 0 and (
    ((surat_sampai is null or surat_sampai = surat) and ayat_sampai >= ayat_dari)
    or (
      surat_sampai is not null and surat_sampai <> surat
      and coalesce(
        array_position(array['Al-Fatihah', 'Al-Baqarah', 'Ali Imran', 'An-Nisa', 'Al-Ma''idah', 'Al-An''am', 'Al-A''raf', 'Al-Anfal', 'At-Taubah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra''d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahf', 'Maryam', 'Thaha', 'Al-Anbiya', 'Al-Hajj', 'Al-Mu''minun', 'An-Nur', 'Al-Furqan', 'Asy-Syu''ara', 'An-Naml', 'Al-Qashash', 'Al-''Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fathir', 'Yasin', 'Ash-Shaffat', 'Shad', 'Az-Zumar', 'Ghafir', 'Fushshilat', 'Asy-Syura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jatsiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Adz-Dzariyat', 'Ath-Thur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi''ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hasyr', 'Al-Mumtahanah', 'Ash-Shaff', 'Al-Jumu''ah', 'Al-Munafiqun', 'At-Taghabun', 'Ath-Thalaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma''arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddatstsir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi''at', '''Abasa', 'At-Takwir', 'Al-Infithar', 'Al-Muthaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'Ath-Thariq', 'Al-A''la', 'Al-Ghasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail', 'Adh-Dhuha', 'Asy-Syarh', 'At-Tin', 'Al-''Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-''Adiyat', 'Al-Qari''ah', 'At-Takatsur', 'Al-''Ashr', 'Al-Humazah', 'Al-Fil', 'Quraisy', 'Al-Ma''un', 'Al-Kautsar', 'Al-Kafirun', 'An-Nashr', 'Al-Lahab', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas']::text[], surat) < array_position(array['Al-Fatihah', 'Al-Baqarah', 'Ali Imran', 'An-Nisa', 'Al-Ma''idah', 'Al-An''am', 'Al-A''raf', 'Al-Anfal', 'At-Taubah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra''d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahf', 'Maryam', 'Thaha', 'Al-Anbiya', 'Al-Hajj', 'Al-Mu''minun', 'An-Nur', 'Al-Furqan', 'Asy-Syu''ara', 'An-Naml', 'Al-Qashash', 'Al-''Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fathir', 'Yasin', 'Ash-Shaffat', 'Shad', 'Az-Zumar', 'Ghafir', 'Fushshilat', 'Asy-Syura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jatsiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Adz-Dzariyat', 'Ath-Thur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi''ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hasyr', 'Al-Mumtahanah', 'Ash-Shaff', 'Al-Jumu''ah', 'Al-Munafiqun', 'At-Taghabun', 'Ath-Thalaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma''arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddatstsir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi''at', '''Abasa', 'At-Takwir', 'Al-Infithar', 'Al-Muthaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'Ath-Thariq', 'Al-A''la', 'Al-Ghasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail', 'Adh-Dhuha', 'Asy-Syarh', 'At-Tin', 'Al-''Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-''Adiyat', 'Al-Qari''ah', 'At-Takatsur', 'Al-''Ashr', 'Al-Humazah', 'Al-Fil', 'Quraisy', 'Al-Ma''un', 'Al-Kautsar', 'Al-Kafirun', 'An-Nashr', 'Al-Lahab', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas']::text[], surat_sampai)
        and ayat_dari <= (array[7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6]::integer[])[array_position(array['Al-Fatihah', 'Al-Baqarah', 'Ali Imran', 'An-Nisa', 'Al-Ma''idah', 'Al-An''am', 'Al-A''raf', 'Al-Anfal', 'At-Taubah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra''d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahf', 'Maryam', 'Thaha', 'Al-Anbiya', 'Al-Hajj', 'Al-Mu''minun', 'An-Nur', 'Al-Furqan', 'Asy-Syu''ara', 'An-Naml', 'Al-Qashash', 'Al-''Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fathir', 'Yasin', 'Ash-Shaffat', 'Shad', 'Az-Zumar', 'Ghafir', 'Fushshilat', 'Asy-Syura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jatsiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Adz-Dzariyat', 'Ath-Thur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi''ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hasyr', 'Al-Mumtahanah', 'Ash-Shaff', 'Al-Jumu''ah', 'Al-Munafiqun', 'At-Taghabun', 'Ath-Thalaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma''arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddatstsir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi''at', '''Abasa', 'At-Takwir', 'Al-Infithar', 'Al-Muthaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'Ath-Thariq', 'Al-A''la', 'Al-Ghasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail', 'Adh-Dhuha', 'Asy-Syarh', 'At-Tin', 'Al-''Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-''Adiyat', 'Al-Qari''ah', 'At-Takatsur', 'Al-''Ashr', 'Al-Humazah', 'Al-Fil', 'Quraisy', 'Al-Ma''un', 'Al-Kautsar', 'Al-Kafirun', 'An-Nashr', 'Al-Lahab', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas']::text[], surat)]
        and ayat_sampai <= (array[7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6]::integer[])[array_position(array['Al-Fatihah', 'Al-Baqarah', 'Ali Imran', 'An-Nisa', 'Al-Ma''idah', 'Al-An''am', 'Al-A''raf', 'Al-Anfal', 'At-Taubah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra''d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahf', 'Maryam', 'Thaha', 'Al-Anbiya', 'Al-Hajj', 'Al-Mu''minun', 'An-Nur', 'Al-Furqan', 'Asy-Syu''ara', 'An-Naml', 'Al-Qashash', 'Al-''Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fathir', 'Yasin', 'Ash-Shaffat', 'Shad', 'Az-Zumar', 'Ghafir', 'Fushshilat', 'Asy-Syura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jatsiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Adz-Dzariyat', 'Ath-Thur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi''ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hasyr', 'Al-Mumtahanah', 'Ash-Shaff', 'Al-Jumu''ah', 'Al-Munafiqun', 'At-Taghabun', 'Ath-Thalaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma''arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddatstsir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi''at', '''Abasa', 'At-Takwir', 'Al-Infithar', 'Al-Muthaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'Ath-Thariq', 'Al-A''la', 'Al-Ghasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail', 'Adh-Dhuha', 'Asy-Syarh', 'At-Tin', 'Al-''Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-''Adiyat', 'Al-Qari''ah', 'At-Takatsur', 'Al-''Ashr', 'Al-Humazah', 'Al-Fil', 'Quraisy', 'Al-Ma''un', 'Al-Kautsar', 'Al-Kafirun', 'An-Nashr', 'Al-Lahab', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas']::text[], surat_sampai)],
        false
      )
    )
  )
) not valid;
alter table public.hifzh_setoran validate constraint hifzh_setoran_rentang_check;

-- Hanya format materi setoran: tetap menggunakan alur pengiriman dan ACL yang ada.
CREATE OR REPLACE FUNCTION public.antrekan_whatsapp_setoran()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_jenis_label text; v_rincian text;
begin
  v_jenis_label := case new.jenis::text
    when 'BC' then 'Membaca sebelum menghafal'
    when 'BR' then 'Menambah hafalan baru'
    when 'TS' then 'Tes hafalan baru'
    when 'TS1' then 'Tes hafalan baru, 1/2 surat pertama'
    when 'TS2' then 'Tes hafalan baru, 1/2 surat kedua'
    when 'TS3' then 'Tes hafalan baru, satu surat full'
    when 'TST' then 'Tes hafalan baru, satu surat full ke penguji terakhir'
    when 'LM' then 'Mengulang hafalan lama'
    else new.jenis::text end;
  v_rincian :=
    '*Jenis Setoran:* ' || v_jenis_label || chr(10) ||
    '*Surat:* ' || new.surat || ' ayat ' || new.ayat_dari || case when new.surat_sampai is not null and new.surat_sampai <> new.surat then ' - ' || new.surat_sampai || ' ayat ' else '-' end || new.ayat_sampai ||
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
$function$;
CREATE OR REPLACE FUNCTION public.kirim_rekap_whatsapp(p_mulai date, p_selesai date, p_santri_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_jumlah integer := 0;
  v_rincian text;
  v_baris text;
begin
  if not public.apakah_admin() and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Hanya admin yang dapat mengirim rekap WhatsApp.' using errcode = '42501';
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
    select '*Setoran Terakhir:* ' || surat || ' ayat ' || ayat_dari || case when surat_sampai is not null and surat_sampai <> surat then ' - ' || surat_sampai || ' ayat ' else '-' end ||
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
$function$;
notify pgrst, 'reload schema';
commit;
