-- Kolom topik & ringkasan materi pada kehadiran (perintah user 2 Jan 2027).
--
-- Notifikasi WhatsApp wali kehadiran selama ini selalu menampilkan
-- "Topik: -" dan "Ringkasan Materi: -" karena form kehadiran belum
-- punya kolom isiannya dan trigger menulis tanda strip secara keras.
-- Kini pengajar bisa mengisi topik dan ringkasan materi per pertemuan
-- di form kehadiran (boleh kosong), tersimpan di baris kehadiran sesi
-- itu, dan trigger menampilkannya menggantikan tanda strip bila terisi.
--
-- - Kolom `topik` dan `ringkasan_materi` teks boleh kosong: baris lama
--   tetap terbaca apa adanya (null) dan notifikasinya tetap "-".
-- - Trigger notifikasi WA wali kehadiran hanya mengganti dua baris
--   itu; format lain persis versi terakhir (20261225150000). Trigger
--   tetap after insert, jadi simpan ulang tidak mengirim notifikasi
--   dobel.
-- Idempoten: aman dijalankan ulang.

alter table public.kehadiran
  add column if not exists topik text,
  add column if not exists ringkasan_materi text;

comment on column public.kehadiran.topik is
  'Topik pertemuan ini, diisi pengajar per pertemuan; kosong bila tidak diisi.';
comment on column public.kehadiran.ringkasan_materi is
  'Ringkasan materi pertemuan ini, diisi pengajar per pertemuan; kosong bila tidak diisi.';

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
    '📚 *Topik:* ' || coalesce(nullif(trim(coalesce(new.topik, '')), ''), '-') || chr(10) ||
    '📝 *Ringkasan Materi:* ' || coalesce(nullif(trim(coalesce(new.ringkasan_materi, '')), ''), '-') || chr(10) ||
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
