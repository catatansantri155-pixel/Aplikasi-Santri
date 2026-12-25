-- Kolom mata pelajaran pada kehadiran (perintah user 25 Des 2026).
--
-- Kehadiran sesi Diniyyah/Ekstrakurikuler kini mencatat mata
-- pelajaran/kegiatan pertemuan itu (mis. AKHLAQ pada slot Ba'da
-- Zhuhur), dipilih pengajar per pertemuan dari daftar mapel/kegiatan
-- yang sudah terkelola. Slot jadwal yang sama dipakai tiap hari,
-- jadi mapel tidak cukup hanya label slot admin.
--
-- - Kolom `mapel` teks boleh kosong: baris lama dan sesi Hifzh
--   tetap terbaca apa adanya (null).
-- - Trigger notifikasi WA wali kehadiran ditambah baris
--   *MATA PELAJARAN:* hanya bila mapel terisi; format lain persis
--   versi terakhir (20261220100100). Trigger tetap after insert,
--   jadi simpan ulang tidak mengirim notifikasi dobel.
-- Idempoten: aman dijalankan ulang.

alter table public.kehadiran
  add column if not exists mapel text;

comment on column public.kehadiran.mapel is
  'Mata pelajaran (diniyyah) / kegiatan (ekstrakurikuler) pertemuan ini; kosong untuk hifzh dan data lama.';

create or replace function public.antrekan_whatsapp_kehadiran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_sesi_label text; v_status_label text; v_rincian text;
begin
  v_sesi_label := case new.sesi_jenis
    when 'hifzh' then 'Hifzh' when 'diniyyah' then 'Diniyyah'
    when 'olahraga' then 'Olahraga'
    when 'ekstrakurikuler' then 'Ekstrakurikuler'
    else new.sesi_jenis::text end;
  v_status_label := case new.status::text
    when 'hadir' then 'Hadir' when 'telat' then 'Hadir terlambat'
    when 'sakit' then 'Sakit' when 'izin' then 'Izin'
    when 'alpa' then 'Alpa (tanpa keterangan)' else new.status::text end;
  v_rincian :=
    '✅ *Status Kehadiran:* *' || v_status_label || '*' || chr(10) ||
    '*Sesi:* ' || v_sesi_label || chr(10) ||
    case when nullif(trim(coalesce(new.mapel, '')), '') is not null
      then '*MATA PELAJARAN:* ' || upper(trim(new.mapel)) || chr(10)
      else '' end ||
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

drop trigger if exists kehadiran_antre_whatsapp on public.kehadiran;
create trigger kehadiran_antre_whatsapp
  after insert on public.kehadiran
  for each row execute function public.antrekan_whatsapp_kehadiran();
