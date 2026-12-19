-- =====================================================================
-- 20261219170000_whatsapp_perbaikan_kalender_rekap.sql
-- Patch dua bug migrasi 20261219160000_whatsapp_semua_modul.sql
-- yang ditemukan saat uji 19 Des 2026:
-- 1) Kalender: insert kalender_pondok gagal 42804 (santri_id uuid,
--    ekspresi text) karena select distinct memilih null tanpa cast.
--    Diperbaiki menjadi null::uuid.
-- 2) Rekap: kirim_rekap_whatsapp gagal 42883 karena sum(sisa)
--    bertipe numeric sedangkan wa_rupiah hanya menerima bigint.
--    Ditambah overload wa_rupiah(numeric).
-- =====================================================================

begin;

-- Overload rupiah untuk numeric (hasil sum() di rekap).
create or replace function public.wa_rupiah(p_nominal numeric)
returns text language sql immutable
as $$
  select public.wa_rupiah(p_nominal::bigint);
$$;

-- Fungsi kalender dengan null::uuid pada kolom santri_id.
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
  select distinct ws.profile_id, null::uuid, 'kalender', new.id, ww.nomor,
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

commit;

notify pgrst, 'reload schema';
