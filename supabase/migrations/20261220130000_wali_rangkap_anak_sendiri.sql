-- =====================================================================
-- Wali rangkap: pengajar yang anaknya belajar di pondok yang sama.
-- Satu akun memegang peran pengajar (utama) + wali (tambahan di
-- profiles.peran_tambahan), ditautkan admin ke anaknya lewat
-- wali_santri seperti wali biasa. UI menyediakan switch "Peran
-- aktif"; mode wali hanya menampilkan laporan anak tertaut.
--
-- Migrasi ini (idempoten, aman dijalankan ulang):
-- 1. Fungsi wali lama yang hanya mengakui peran UTAMA wali kini
--    mengakui peran wali utama maupun tambahan: perizinan,
--    keuangan, kesehatan, informasi sasaran peran/kelas/santri,
--    kalender, unggah lampiran/bukti, dan penerima notifikasi.
--    Notifikasi WhatsApp sudah berbasis tautan wali_santri, jadi
--    otomatis sampai ke akun rangkap ini.
-- 2. Kunci anak sendiri di database: orang tua yang tertaut ke
--    santri tidak dapat menambah/mengubah/menghapus setoran,
--    ujian, nilai, catatan, dan kehadiran anaknya sendiri —
--    perlu diisi pengajar lain. Admin tetap dapat mengoreksi;
--    jalur service-role/SQL Editor (auth.uid() null) tidak diblokir.
-- =====================================================================

begin;

-- Peran milik pengguna tertentu (utama atau tambahan).
create or replace function private.punya_peran_pengguna(
  p_id uuid, p_peran text
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_id
      and (p.peran::text = p_peran
           or p_peran = any (coalesce(p.peran_tambahan, '{}'::public.peran[])::text[]))
  );
$$;
revoke all on function private.punya_peran_pengguna(uuid, text)
  from public, anon;
grant execute on function private.punya_peran_pengguna(uuid, text)
  to authenticated;

-- 1a) Perizinan: wali utama/tambahan yang tertaut ke anak.
create or replace function private.wali_anak_izin(p_anak uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and private.punya_peran_pengguna(auth.uid(), 'wali')
     and exists (
       select 1 from public.wali_santri w
       where w.profile_id = auth.uid() and w.santri_id = p_anak
     );
$$;

-- 1b) Keuangan: sama.
create or replace function private.wali_keuangan(p_anak uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and private.punya_peran_pengguna(auth.uid(), 'wali')
     and exists (
       select 1 from public.wali_santri w
       where w.profile_id = auth.uid() and w.santri_id = p_anak
     );
$$;

-- 1c) Kesehatan: petugas, atau wali tertaut (utama/tambahan).
create or replace function private.lihat_kesehatan(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.kesehatan_santri k
    where k.id = p_id and (
      private.petugas_kesehatan()
      or (k.dihapus_pada is null
          and private.punya_peran_pengguna(auth.uid(), 'wali')
          and exists (
            select 1 from public.wali_santri w
            where w.profile_id = auth.uid() and w.santri_id = k.santri_id
          ))
    )
  );
$$;

-- 1d) Informasi: sasaran peran cocok dengan peran mana pun milik
-- pengguna; sasaran kelas/santri berlaku bagi wali tertaut.
create or replace function private.informasi_untuk_saya(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.informasi_pondok i
    join public.profiles p on p.id = auth.uid()
    where i.id = p_id and i.dihapus_pada is null and i.status = 'terbit'
      and (i.berakhir_pada is null or i.berakhir_pada > now())
      and (
        i.sasaran = 'semua'
        or (i.sasaran = 'peran'
            and private.punya_peran_pengguna(p.id, i.sasaran_peran))
        or (i.sasaran = 'pengguna' and i.sasaran_id = p.id)
        or (private.punya_peran_pengguna(p.id, 'wali')
            and i.sasaran in ('kelas', 'santri')
            and exists (
              select 1 from public.wali_santri w
              join public.santri s on s.id = w.santri_id
              where w.profile_id = p.id
                and ((i.sasaran = 'santri' and i.sasaran_id = s.id)
                     or (i.sasaran = 'kelas' and i.sasaran_id = s.kelas_id))
            ))
      )
  );
$$;

-- 1e) Kalender: staf melihat semua agenda kelas (mode wali disaring
-- di UI); wali murni hanya agenda umum + kelas anaknya.
create or replace function private.lihat_kalender(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.kalender_pondok k
    where k.id = p_id and (
      private.admin_pondok()
      or (k.dihapus_pada is null and (
        k.kelas_id is null
        or public.apakah_staff()
        or exists (
          select 1 from public.wali_santri w
          join public.santri s on s.id = w.santri_id
          where w.profile_id = auth.uid() and s.kelas_id = k.kelas_id
        )
      ))
    )
  );
$$;

-- 1f) Unggah lampiran izin / bukti bayar oleh wali rangkap.
drop policy if exists izin_lampiran_tambah on storage.objects;
create policy izin_lampiran_tambah on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'perizinan-lampiran'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
    and private.punya_peran_pengguna((select auth.uid()), 'wali')
  );
drop policy if exists keuangan_bukti_tambah on storage.objects;
create policy keuangan_bukti_tambah on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'keuangan-bukti'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
    and (private.punya_peran_pengguna((select auth.uid()), 'admin')
         or private.punya_peran_pengguna((select auth.uid()), 'wali'))
  );

-- 1g) Penerima notifikasi izin & keuangan: wali tertaut utama/tambahan.
create or replace function private.kirim_notifikasi_izin()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_nama text; label text;
begin
  select s.nama into v_nama from public.santri s where s.id = new.santri_id;
  label = case new.status
    when 'menunggu' then 'Pengajuan izin menunggu pemeriksaan'
    when 'perlu_perbaikan' then 'Pengajuan izin perlu diperbaiki'
    when 'disetujui' then 'Izin disetujui'
    when 'ditolak' then 'Izin ditolak'
    when 'dibatalkan' then 'Izin dibatalkan'
    when 'sedang_izin' then 'Keberangkatan santri dicatat'
    when 'sudah_kembali' then 'Santri sudah kembali' end;
  insert into public.notifikasi_perizinan (izin_id, pengguna_id, revisi, judul)
  select new.id, p.id, new.revisi, label || ' · ' || v_nama
  from public.profiles p
  where p.id <> auth.uid()
    and (private.punya_peran_pengguna(p.id, 'admin')
         or private.punya_peran_pengguna(p.id, 'musyrif')
         or (new.status <> 'menunggu'
             and private.punya_peran_pengguna(p.id, 'wali')
             and exists (
               select 1 from public.wali_santri w
               where w.profile_id = p.id and w.santri_id = new.santri_id
             )))
  on conflict (izin_id, pengguna_id, revisi) do nothing;
  return new;
end $$;
revoke all on function private.kirim_notifikasi_izin()
  from public, anon, authenticated;

create or replace function private.rekam_keuangan(
  p_id uuid, p_aksi text, p_catatan text,
  p_bayar uuid default null, p_naik boolean default true
) returns void language plpgsql security definer set search_path = '' as $$
declare v public.tagihan_santri; v_nama text; v_anak text;
begin
  if auth.uid() is null then
    raise exception 'Sesi diperlukan' using errcode = '42501';
  end if;
  if p_naik then
    update public.tagihan_santri
       set revisi = revisi + 1, updated_at = now()
     where id = p_id returning * into v;
  else
    select * into v from public.tagihan_santri where id = p_id;
  end if;
  select p.nama into v_nama from public.profiles p where p.id = auth.uid();
  select s.nama into v_anak from public.santri s where s.id = v.santri_id;
  insert into public.keuangan_log
    (tagihan_id, pembayaran_id, pelaku_id, pelaku_nama, aksi, catatan, revisi)
  values (p_id, p_bayar, auth.uid(), v_nama, p_aksi, p_catatan, v.revisi);
  insert into public.notifikasi_keuangan (tagihan_id, pengguna_id, revisi, judul)
  select v.id, p.id, v.revisi, p_aksi || ' · ' || v_anak || ' · ' || v.judul
  from public.profiles p
  where p.id <> auth.uid()
    and (private.punya_peran_pengguna(p.id, 'admin')
         or (private.punya_peran_pengguna(p.id, 'wali')
             and exists (
               select 1 from public.wali_santri w
               where w.profile_id = p.id and w.santri_id = v.santri_id
             )))
  on conflict do nothing;
end $$;
revoke all on function private.rekam_keuangan(uuid, text, text, uuid, boolean)
  from public, anon, authenticated;

-- 2) Kunci anak sendiri.
create or replace function private.jaga_bukan_anak_sendiri()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_santri uuid; r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if auth.uid() is null then
    return r;
  end if;
  if private.punya_peran_pengguna(auth.uid(), 'admin') then
    return r;
  end if;
  v_santri := (to_jsonb(r) ->> 'santri_id')::uuid;
  if v_santri is not null and exists (
    select 1 from public.wali_santri w
    where w.profile_id = auth.uid() and w.santri_id = v_santri
  ) then
    raise exception 'Santri ini anak Anda sendiri, jadi setoran, penilaian, ujian, catatan, dan kehadirannya perlu diisi pengajar lain. Admin tetap dapat mengoreksi bila ada kekeliruan.'
      using errcode = '42501';
  end if;
  return r;
end $$;
revoke all on function private.jaga_bukan_anak_sendiri()
  from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'kehadiran', 'hifzh_setoran', 'hifzh_ujian',
    'diniyyah_nilai_harian', 'diniyyah_ujian',
    'ekstrakurikuler_nilai_harian', 'ekstrakurikuler_ujian',
    'catatan_musyrif', 'olahraga_kehadiran'
  ] loop
    execute format(
      'drop trigger if exists jaga_bukan_anak_sendiri on public.%I', t);
    execute format(
      'create trigger jaga_bukan_anak_sendiri '
      'before insert or update or delete on public.%I '
      'for each row execute function private.jaga_bukan_anak_sendiri()', t);
  end loop;
end $$;

commit;
