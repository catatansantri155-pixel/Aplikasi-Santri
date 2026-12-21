-- =====================================================================
-- Penautan pengajar-kelas (perintah user 21 Des 2026, tampilan
-- disetujui 17.57 WIB, transisi KETAT: pengajar yang belum
-- ditautkan tidak melihat santri apa pun sampai ditautkan admin).
--
-- Satu pengajar dapat mengajar kelas berbeda untuk peran berbeda
-- (mis. diniyyah Kelas 1, hifzh Kelas 3). Aturan sesudah migrasi:
-- - Admin melihat/mengisi semua (kecuali nilai ekstrakurikuler yang
--   tetap hanya pengajarnya, 20261220140000).
-- - Wali tetap hanya anaknya (termasuk wali rangkap); kunci
--   tidak-menilai-anak-sendiri (20261220130000) tetap berlaku.
-- - Pengajar/musyrif hanya membaca/mengisi santri kelas tautannya
--   UNTUK MODUL ITU: setoran/ujian hifzh (pengajar_hifzh), nilai
--   diniyyah (pengajar_diniyyah), nilai ekstrakurikuler
--   (pengajar_ekstrakurikuler), catatan musyrif + olahraga
--   (gabungan tautan hifzh/diniyyah/musyrif), kehadiran mengikuti
--   jenis sesinya, kesehatan + perizinan (musyrif tertaut).
-- - Daftar santri umum = gabungan kelas dari semua peran tautannya.
-- - Pengajar tanpa tautan: nol santri di semua modul di atas.
-- - Keuangan, informasi, kalender tidak berubah.
-- Idempoten: aman dijalankan ulang.
--
-- URUTAN AMAN: terapkan migrasi ini DULU, lalu admin segera
-- menautkan semua pengajar di Panel Admin > Akun > Penautan
-- Pengajar-Kelas (tampilan deploy boleh sebelum/sesudah; sebelum
-- migrasi tombol simpan menampilkan pesan migrasi, sesudah migrasi
-- pengajar belum tertaut langsung nol santri sampai ditautkan).
-- =====================================================================

begin;

create table if not exists public.pengajar_kelas (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  peran      public.peran not null check (
    peran in (
      'pengajar_hifzh',
      'pengajar_diniyyah',
      'pengajar_ekstrakurikuler',
      'musyrif'
    )
  ),
  kelas_id   uuid not null references public.kelas (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, peran, kelas_id)
);
comment on table public.pengajar_kelas is
  'Penautan pengajar ke kelas per peran/modul. Satu baris = satu akun mengajar satu kelas dalam satu peran. Pengajar tanpa baris tidak melihat santri apa pun.';

alter table public.pengajar_kelas enable row level security;
revoke all on public.pengajar_kelas from anon;
grant select, insert, update, delete on public.pengajar_kelas to authenticated;
grant all on public.pengajar_kelas to service_role;

drop policy if exists pengajar_kelas_admin on public.pengajar_kelas;
create policy pengajar_kelas_admin on public.pengajar_kelas
  for all to authenticated
  using (public.apakah_admin())
  with check (public.apakah_admin());

drop policy if exists pengajar_kelas_baca_sendiri on public.pengajar_kelas;
create policy pengajar_kelas_baca_sendiri on public.pengajar_kelas
  for select to authenticated
  using (profile_id = auth.uid());

-- Apakah pengguna login tertaut ke kelas santri ini untuk peran p?
create or replace function public.tertaut_kelas_santri(
  p_santri_id uuid,
  p_peran public.peran
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.pengajar_kelas pk
      join public.santri s on s.kelas_id = pk.kelas_id
     where pk.profile_id = auth.uid()
       and pk.peran = p_peran
       and s.id = p_santri_id
  );
$$;
comment on function public.tertaut_kelas_santri(uuid, public.peran) is
  'true bila pengguna login ditautkan admin ke kelas santri ini untuk peran p.';
revoke all on function public.tertaut_kelas_santri(uuid, public.peran)
  from public, anon;
grant execute on function public.tertaut_kelas_santri(uuid, public.peran)
  to authenticated;

-- Tertaut untuk salah satu peran modul (catatan/olahraga).
create or replace function public.tertaut_kelas_santri_salah_satu(
  p_santri_id uuid,
  p_peran public.peran[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.pengajar_kelas pk
      join public.santri s on s.kelas_id = pk.kelas_id
     where pk.profile_id = auth.uid()
       and pk.peran = any (p_peran)
       and s.id = p_santri_id
  );
$$;
revoke all on function public.tertaut_kelas_santri_salah_satu(uuid, public.peran[])
  from public, anon;
grant execute on function public.tertaut_kelas_santri_salah_satu(uuid, public.peran[])
  to authenticated;

-- Wali tertaut ke santri ini (utama maupun rangkap)?
create or replace function public.wali_dari_santri(p_santri_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wali_santri ws
     where ws.profile_id = auth.uid() and ws.santri_id = p_santri_id
  );
$$;
revoke all on function public.wali_dari_santri(uuid) from public, anon;
grant execute on function public.wali_dari_santri(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Gerbang baca umum (daftar santri + semua policy *_baca lama):
-- admin semua; wali anaknya; pengajar/musyrif hanya gabungan kelas
-- tautan semua perannya. Tanpa tautan = nol santri.
-- ---------------------------------------------------------------------
create or replace function public.boleh_lihat_santri(p_santri_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.apakah_admin()
      or public.wali_dari_santri(p_santri_id)
      or public.tertaut_kelas_santri_salah_satu(
           p_santri_id,
           array['pengajar_hifzh', 'pengajar_diniyyah',
                 'pengajar_ekstrakurikuler', 'musyrif']::public.peran[]
         );
$$;
comment on function public.boleh_lihat_santri(uuid) is
  'Gerbang baca per santri (21 Des 2026): admin semua; wali hanya anaknya; pengajar/musyrif hanya santri kelas tautannya (gabungan semua peran); belum ditautkan = tidak melihat santri apa pun.';

-- Tautan wali-santri tidak lagi terbaca semua staf.
drop policy if exists wali_santri_baca on public.wali_santri;
create policy wali_santri_baca on public.wali_santri
  for select to authenticated
  using (public.apakah_admin() or profile_id = auth.uid());

-- Log revisi kehadiran mengikuti gerbang santri terkait.
drop policy if exists log_revisi_baca on public.kehadiran_log_revisi;
create policy log_revisi_baca on public.kehadiran_log_revisi
  for select to authenticated
  using (
    public.apakah_admin()
    or exists (
      select 1 from public.kehadiran k
      where k.id = kehadiran_log_revisi.kehadiran_id
        and public.boleh_lihat_santri(k.santri_id)
    )
  );

-- ---------------------------------------------------------------------
-- Policy RESTRICTIVE per modul (AND dengan policy lama): baca dan
-- tulis hanya admin, wali anaknya (baca), atau pengajar tertaut
-- kelas santri itu untuk peran modul tersebut.
-- ---------------------------------------------------------------------

-- hifzh_setoran + hifzh_ujian: pengajar_hifzh tertaut.
drop policy if exists setoran_kelas_select on public.hifzh_setoran;
create policy setoran_kelas_select on public.hifzh_setoran
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists setoran_kelas_insert on public.hifzh_setoran;
create policy setoran_kelas_insert on public.hifzh_setoran
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists setoran_kelas_update on public.hifzh_setoran;
create policy setoran_kelas_update on public.hifzh_setoran
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists setoran_kelas_delete on public.hifzh_setoran;
create policy setoran_kelas_delete on public.hifzh_setoran
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));

drop policy if exists ujian_hifzh_kelas_select on public.hifzh_ujian;
create policy ujian_hifzh_kelas_select on public.hifzh_ujian
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists ujian_hifzh_kelas_insert on public.hifzh_ujian;
create policy ujian_hifzh_kelas_insert on public.hifzh_ujian
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists ujian_hifzh_kelas_update on public.hifzh_ujian;
create policy ujian_hifzh_kelas_update on public.hifzh_ujian
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));
drop policy if exists ujian_hifzh_kelas_delete on public.hifzh_ujian;
create policy ujian_hifzh_kelas_delete on public.hifzh_ujian
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'));

-- diniyyah_nilai_harian + diniyyah_ujian: pengajar_diniyyah tertaut.
drop policy if exists nilai_harian_kelas_select on public.diniyyah_nilai_harian;
create policy nilai_harian_kelas_select on public.diniyyah_nilai_harian
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists nilai_harian_kelas_insert on public.diniyyah_nilai_harian;
create policy nilai_harian_kelas_insert on public.diniyyah_nilai_harian
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists nilai_harian_kelas_update on public.diniyyah_nilai_harian;
create policy nilai_harian_kelas_update on public.diniyyah_nilai_harian
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists nilai_harian_kelas_delete on public.diniyyah_nilai_harian;
create policy nilai_harian_kelas_delete on public.diniyyah_nilai_harian
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));

drop policy if exists ujian_diniyyah_kelas_select on public.diniyyah_ujian;
create policy ujian_diniyyah_kelas_select on public.diniyyah_ujian
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists ujian_diniyyah_kelas_insert on public.diniyyah_ujian;
create policy ujian_diniyyah_kelas_insert on public.diniyyah_ujian
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists ujian_diniyyah_kelas_update on public.diniyyah_ujian;
create policy ujian_diniyyah_kelas_update on public.diniyyah_ujian
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));
drop policy if exists ujian_diniyyah_kelas_delete on public.diniyyah_ujian;
create policy ujian_diniyyah_kelas_delete on public.diniyyah_ujian
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'));

-- ekstrakurikuler nilai/ujian: pengajar_ekstrakurikuler tertaut
-- (admin tetap hanya membaca, aturan hanya-pengajar tidak berubah).
drop policy if exists ekstrakurikuler_nilai_kelas_select
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_kelas_select
  on public.ekstrakurikuler_nilai_harian
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_nilai_kelas_insert
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_kelas_insert
  on public.ekstrakurikuler_nilai_harian
  as restrictive for insert to authenticated
  with check (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_nilai_kelas_update
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_kelas_update
  on public.ekstrakurikuler_nilai_harian
  as restrictive for update to authenticated
  using (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  with check (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_nilai_kelas_delete
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_kelas_delete
  on public.ekstrakurikuler_nilai_harian
  as restrictive for delete to authenticated
  using (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));

drop policy if exists ekstrakurikuler_ujian_kelas_select
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_kelas_select
  on public.ekstrakurikuler_ujian
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_ujian_kelas_insert
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_kelas_insert
  on public.ekstrakurikuler_ujian
  as restrictive for insert to authenticated
  with check (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_ujian_kelas_update
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_kelas_update
  on public.ekstrakurikuler_ujian
  as restrictive for update to authenticated
  using (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  with check (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));
drop policy if exists ekstrakurikuler_ujian_kelas_delete
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_kelas_delete
  on public.ekstrakurikuler_ujian
  as restrictive for delete to authenticated
  using (public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'));

-- catatan_musyrif + olahraga_kehadiran: gabungan tautan
-- hifzh/diniyyah/musyrif (peran yang boleh mengisi modul ini).
drop policy if exists catatan_kelas_select on public.catatan_musyrif;
create policy catatan_kelas_select on public.catatan_musyrif
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists catatan_kelas_insert on public.catatan_musyrif;
create policy catatan_kelas_insert on public.catatan_musyrif
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists catatan_kelas_update on public.catatan_musyrif;
create policy catatan_kelas_update on public.catatan_musyrif
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists catatan_kelas_delete on public.catatan_musyrif;
create policy catatan_kelas_delete on public.catatan_musyrif
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));

drop policy if exists olahraga_hadir_kelas_select on public.olahraga_kehadiran;
create policy olahraga_hadir_kelas_select on public.olahraga_kehadiran
  as restrictive for select to authenticated
  using (public.apakah_admin() or public.wali_dari_santri(santri_id)
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists olahraga_hadir_kelas_insert on public.olahraga_kehadiran;
create policy olahraga_hadir_kelas_insert on public.olahraga_kehadiran
  as restrictive for insert to authenticated
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists olahraga_hadir_kelas_update on public.olahraga_kehadiran;
create policy olahraga_hadir_kelas_update on public.olahraga_kehadiran
  as restrictive for update to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]))
  with check (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));
drop policy if exists olahraga_hadir_kelas_delete on public.olahraga_kehadiran;
create policy olahraga_hadir_kelas_delete on public.olahraga_kehadiran
  as restrictive for delete to authenticated
  using (public.apakah_admin()
         or public.tertaut_kelas_santri_salah_satu(
              santri_id,
              array['pengajar_hifzh', 'pengajar_diniyyah', 'musyrif']::public.peran[]));

-- kehadiran: mengikuti jenis sesi (hifzh/diniyyah/ekstrakurikuler).
-- Sesi ekstrakurikuler admin tetap tidak mengisi langsung.
drop policy if exists kehadiran_kelas_select on public.kehadiran;
create policy kehadiran_kelas_select on public.kehadiran
  as restrictive for select to authenticated
  using (
    public.apakah_admin() or public.wali_dari_santri(santri_id)
    or (sesi_jenis = 'hifzh'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
    or (sesi_jenis = 'diniyyah'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
    or (sesi_jenis = 'ekstrakurikuler'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  );
drop policy if exists kehadiran_kelas_insert on public.kehadiran;
create policy kehadiran_kelas_insert on public.kehadiran
  as restrictive for insert to authenticated
  with check (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (sesi_jenis = 'hifzh'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
    or (sesi_jenis = 'diniyyah'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
    or (sesi_jenis = 'ekstrakurikuler'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  );
drop policy if exists kehadiran_kelas_update on public.kehadiran;
create policy kehadiran_kelas_update on public.kehadiran
  as restrictive for update to authenticated
  using (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (sesi_jenis = 'hifzh'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
    or (sesi_jenis = 'diniyyah'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
    or (sesi_jenis = 'ekstrakurikuler'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  )
  with check (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (sesi_jenis = 'hifzh'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
    or (sesi_jenis = 'diniyyah'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
    or (sesi_jenis = 'ekstrakurikuler'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  );
drop policy if exists kehadiran_kelas_delete on public.kehadiran;
create policy kehadiran_kelas_delete on public.kehadiran
  as restrictive for delete to authenticated
  using (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (sesi_jenis = 'hifzh'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh'))
    or (sesi_jenis = 'diniyyah'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_diniyyah'))
    or (sesi_jenis = 'ekstrakurikuler'
        and public.tertaut_kelas_santri(santri_id, 'pengajar_ekstrakurikuler'))
  );

-- ---------------------------------------------------------------------
-- Kesehatan + perizinan (musyrif): hanya musyrif tertaut kelas
-- santri itu; admin semua; wali anaknya seperti sebelumnya.
-- Tulis lewat RPC security definer dijaga pemicu di bawah.
-- ---------------------------------------------------------------------
create or replace function private.lihat_kesehatan(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.kesehatan_santri k
    where k.id = p_id and (
      public.apakah_admin()
      or public.tertaut_kelas_santri(k.santri_id, 'musyrif')
      or (k.dihapus_pada is null
          and private.punya_peran_pengguna(auth.uid(), 'wali')
          and public.wali_dari_santri(k.santri_id))
    )
  );
$$;

create or replace function private.boleh_lihat_izin(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.perizinan_santri i
    where i.id = p_id and (
      public.apakah_admin()
      or public.tertaut_kelas_santri(i.santri_id, 'musyrif')
      or private.wali_anak_izin(i.santri_id)
    )
  );
$$;

create or replace function public.jaga_kelas_musyrif()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- auth.uid() null = service_role/SQL langsung; admin bebas;
  -- wali mengurus anaknya sendiri (perizinan); musyrif hanya
  -- santri kelas tautannya.
  if auth.uid() is not null
     and not public.apakah_admin()
     and not public.wali_dari_santri(new.santri_id)
     and not public.tertaut_kelas_santri(new.santri_id, 'musyrif') then
    raise exception 'Santri ini bukan kelas tautan Anda. Minta admin menautkan Anda ke kelasnya di Penautan Pengajar-Kelas.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.jaga_kelas_musyrif()
  from public, anon, authenticated;

drop trigger if exists kesehatan_jaga_kelas_trg on public.kesehatan_santri;
create trigger kesehatan_jaga_kelas_trg
  before insert or update of santri_id on public.kesehatan_santri
  for each row execute function public.jaga_kelas_musyrif();

drop trigger if exists perizinan_jaga_kelas_trg on public.perizinan_santri;
create trigger perizinan_jaga_kelas_trg
  before insert or update of santri_id on public.perizinan_santri
  for each row execute function public.jaga_kelas_musyrif();

commit;

notify pgrst, 'reload schema';
