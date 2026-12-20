-- =====================================================================
-- 20261220100100_ekstrakurikuler_rangkap_wali_wa.sql
--
-- Prasyarat: 20261220100000_peran_ekstrakurikuler_enum.sql sudah
-- dijalankan lebih dulu (nilai enum 'pengajar_ekstrakurikuler' dan
-- sesi 'ekstrakurikuler' harus sudah ter-commit sebelum dipakai di
-- sini). Seluruh file ini idempoten: aman dijalankan ulang.
--
-- Isi:
-- 1) Peran rangkap: profiles.peran_tambahan + profiles.nomor_whatsapp,
--    fungsi punya_peran(), apakah_admin()/apakah_staff() memakai
--    punya_peran (staf kini termasuk pengajar_ekstrakurikuler), dan
--    penjaga profiles_jaga_peran diperluas ke peran_tambahan
--    (nomor_whatsapp boleh diubah sendiri, dinormalisasi ke 62...).
-- 2) Modul ekstrakurikuler: daftar kegiatan, nilai harian, dan nilai
--    ujian (pola diniyyah_nilai_harian/diniyyah_ujian). Baca staf /
--    wali anaknya, tulis hanya admin/pengajar_ekstrakurikuler.
-- 3) Policy tulis hifzh, diniyyah, dan kehadiran (restrictive
--    20261109022431 + permissive 0005/audit) memakai punya_peran agar
--    pengajar rangkap bisa menulis di kedua modulnya; kehadiran
--    menambah sesi 'ekstrakurikuler' untuk pengajar_ekstrakurikuler.
-- 4) Nomor WhatsApp wali dari pendaftaran: pastikan_profil_wali()
--    membaca raw_user_meta_data (nama + nomor_whatsapp), menyimpan
--    nomor ternormalisasi ke profiles.nomor_whatsapp, dan meng-upsert
--    wali_whatsapp bila wali sudah tertaut santri. Pemicu pada
--    wali_santri (penautan) dan profiles (ganti nomor) menjaga
--    wali_whatsapp tetap sinkron dengan profiles.nomor_whatsapp.
-- 5) Notifikasi WhatsApp ekstrakurikuler: penilaian harian dan ujian
--    mengikuti pola penilaian/ujian diniyyah format terbaru
--    (20261219190000), kehadiran sesi ekstrakurikuler berlabel
--    "Ekstrakurikuler".
-- =====================================================================

begin;

create schema if not exists private;

-- ---------------------------------------------------------------------
-- 1a) Kolom baru profiles.
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists peran_tambahan public.peran[] not null default '{}',
  add column if not exists nomor_whatsapp text;

comment on column public.profiles.peran_tambahan is
  'Peran tambahan (rangkap) di luar peran utama profiles.peran. Hanya admin yang boleh mengubah (pemicu profiles_jaga_peran).';
comment on column public.profiles.nomor_whatsapp is
  'Nomor WhatsApp pengguna format internasional tanpa plus (62...). Wali mengisi saat daftar; boleh diubah sendiri. Untuk wali tertaut santri, nomor ini disinkronkan ke wali_whatsapp.';

-- Backfill: wali yang nomornya sudah dicatat admin di wali_whatsapp
-- ikut terisi di profilnya (hanya yang masih kosong).
update public.profiles p
   set nomor_whatsapp = ww.nomor
  from public.wali_whatsapp ww
 where ww.profile_id = p.id
   and p.nomor_whatsapp is null;

-- ---------------------------------------------------------------------
-- 1b) Pembantu nomor WhatsApp (private, hanya dipakai fungsi/pemicu
--     security definer di bawah).
-- ---------------------------------------------------------------------

-- "08xxxxxxxxxx" / "+62 8xx-xxxx" / "8xxxxxxxxxx" -> "628xxxxxxxxxx".
-- Mengembalikan null bila hasil akhir tidak cocok pola wali_whatsapp.
create or replace function private.normalisasi_nomor_whatsapp(p_nomor text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_nomor text := regexp_replace(coalesce(p_nomor, ''), '[^0-9]', '', 'g');
begin
  if v_nomor = '' then
    return null;
  end if;
  if left(v_nomor, 1) = '0' then
    v_nomor := '62' || substr(v_nomor, 2);
  elsif left(v_nomor, 1) = '8' then
    v_nomor := '62' || v_nomor;
  end if;
  if v_nomor ~ '^62[0-9]{8,14}$' then
    return v_nomor;
  end if;
  return null;
end;
$$;
revoke all on function private.normalisasi_nomor_whatsapp(text)
  from public, anon, authenticated;

-- Upsert wali_whatsapp dari profiles.nomor_whatsapp, hanya bila wali
-- sudah tertaut minimal satu santri dan nomornya valid.
-- profiles.nomor_whatsapp adalah sumber kebenaran nomor wali.
create or replace function private.sinkron_wali_whatsapp(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nomor text;
begin
  select private.normalisasi_nomor_whatsapp(p.nomor_whatsapp)
    into v_nomor
    from public.profiles p
   where p.id = p_profile_id;
  if v_nomor is null then
    return;
  end if;
  if not exists (
    select 1 from public.wali_santri ws where ws.profile_id = p_profile_id
  ) then
    return;
  end if;
  insert into public.wali_whatsapp (profile_id, nomor)
  values (p_profile_id, v_nomor)
  on conflict (profile_id) do update
    set nomor = excluded.nomor
    where public.wali_whatsapp.nomor is distinct from excluded.nomor;
end;
$$;
revoke all on function private.sinkron_wali_whatsapp(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1c) punya_peran + apakah_admin/apakah_staff berbasis peran rangkap.
-- ---------------------------------------------------------------------
create or replace function public.punya_peran(p public.peran)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select pr.peran = p or p = any (pr.peran_tambahan)
       from public.profiles pr
      where pr.id = auth.uid()),
    false
  );
$$;
comment on function public.punya_peran(public.peran) is
  'true bila pengguna login memegang peran p, sebagai peran utama (profiles.peran) maupun peran tambahan/rangkap (profiles.peran_tambahan).';

create or replace function public.apakah_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.punya_peran('admin');
$$;

create or replace function public.apakah_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.punya_peran('admin')
      or public.punya_peran('pengajar_hifzh')
      or public.punya_peran('pengajar_diniyyah')
      or public.punya_peran('pengajar_ekstrakurikuler')
      or public.punya_peran('musyrif');
$$;
comment on function public.apakah_staff() is
  'true bila pengguna login adalah staf (admin/pengajar hifzh/diniyyah/ekstrakurikuler/musyrif, utama maupun rangkap), bukan wali.';

-- ---------------------------------------------------------------------
-- 1d) Penjaga peran (menggantikan versi 0003): non-admin tidak bisa
--     mengubah peran maupun peran_tambahan, dan tidak bisa menyisipkan
--     profil baru berisi peran_tambahan (celah pendaftaran wali
--     mandiri 0006). nomor_whatsapp boleh diubah sendiri dan selalu
--     dinormalisasi ke format 62...; nomor tidak valid ditolak.
-- ---------------------------------------------------------------------
create or replace function public.profiles_jaga_peran()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nomor text;
begin
  if new.nomor_whatsapp is not null then
    v_nomor := private.normalisasi_nomor_whatsapp(new.nomor_whatsapp);
    if v_nomor is null then
      raise exception 'Nomor WhatsApp tidak valid. Isi nomor aktif diawali 08 atau 62.'
        using errcode = '23514';
    end if;
    new.nomor_whatsapp := v_nomor;
  end if;

  if tg_op = 'INSERT' then
    -- auth.uid() null = service_role/SQL langsung (jalur admin server).
    if auth.uid() is not null
       and not public.apakah_admin()
       and coalesce(array_length(new.peran_tambahan, 1), 0) > 0 then
      raise exception 'Hanya admin yang boleh menetapkan peran tambahan pengguna.';
    end if;
    return new;
  end if;

  if (new.peran is distinct from old.peran
      or new.peran_tambahan is distinct from old.peran_tambahan)
     and not public.apakah_admin() then
    raise exception 'Hanya admin yang boleh mengubah peran pengguna.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_jaga_peran_trg on public.profiles;
create trigger profiles_jaga_peran_trg
  before insert or update of peran, peran_tambahan, nomor_whatsapp
  on public.profiles
  for each row execute function public.profiles_jaga_peran();

-- Policy pendaftaran wali mandiri (0006) diperketat sejalan penjaga di
-- atas: profil sendiri, peran tepat 'wali', tanpa peran tambahan.
-- nomor_whatsapp boleh ikut diisi saat daftar.
drop policy if exists profiles_tambah_wali_sendiri on public.profiles;
create policy profiles_tambah_wali_sendiri on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and peran = 'wali'
    and peran_tambahan = '{}'::public.peran[]
  );
comment on policy profiles_tambah_wali_sendiri on public.profiles is
  'Pendaftaran mandiri wali (0006, diperketat 20261220100100): profil milik sendiri, hanya berperan wali, tanpa peran tambahan.';

-- ---------------------------------------------------------------------
-- 2) Tabel ekstrakurikuler.
-- ---------------------------------------------------------------------
create table if not exists public.ekstrakurikuler_kegiatan (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null check (char_length(btrim(nama)) between 1 and 100),
  aktif      boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.ekstrakurikuler_kegiatan is
  'Daftar kegiatan ekstrakurikuler terkelola (pola diniyyah_mapel). Nilai menyimpan nama kegiatan sebagai teks; nonaktifkan (aktif=false) adalah jalan aman menonaktifkan kegiatan berriwayat.';

-- Nama kegiatan unik tanpa memandang huruf besar/kecil.
create unique index if not exists ekstrakurikuler_kegiatan_nama_unik
  on public.ekstrakurikuler_kegiatan (lower(nama));

create table if not exists public.ekstrakurikuler_nilai_harian (
  id         uuid primary key default gen_random_uuid(),
  santri_id  uuid not null references public.santri (id) on delete cascade,
  tanggal    date not null,
  kegiatan   text not null check (char_length(trim(kegiatan)) > 0),
  nilai      numeric(5, 2) not null check (nilai >= 0 and nilai <= 100),
  pengisi_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (santri_id, tanggal, kegiatan)
);
comment on table public.ekstrakurikuler_nilai_harian is
  'Nilai harian ekstrakurikuler per kegiatan (pola diniyyah_nilai_harian, kegiatan berperan sebagai mapel).';

create table if not exists public.ekstrakurikuler_ujian (
  id          uuid primary key default gen_random_uuid(),
  santri_id   uuid not null references public.santri (id) on delete cascade,
  semester_id uuid not null references public.semester (id),
  kegiatan    text not null check (char_length(trim(kegiatan)) > 0),
  nilai       numeric(5, 2) not null check (nilai >= 0 and nilai <= 100),
  pengisi_id  uuid not null references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (santri_id, semester_id, kegiatan)
);
comment on table public.ekstrakurikuler_ujian is
  'Nilai ujian ekstrakurikuler per semester per kegiatan (pola diniyyah_ujian, kegiatan berperan sebagai mapel).';

create index if not exists idx_ekstrakurikuler_harian_santri
  on public.ekstrakurikuler_nilai_harian (santri_id, tanggal);
create index if not exists idx_ekstrakurikuler_ujian_santri
  on public.ekstrakurikuler_ujian (santri_id, semester_id);

drop trigger if exists ekstrakurikuler_kegiatan_set_updated_at
  on public.ekstrakurikuler_kegiatan;
create trigger ekstrakurikuler_kegiatan_set_updated_at
  before update on public.ekstrakurikuler_kegiatan
  for each row execute function public.set_updated_at();

drop trigger if exists ekstrakurikuler_nilai_harian_set_updated_at
  on public.ekstrakurikuler_nilai_harian;
create trigger ekstrakurikuler_nilai_harian_set_updated_at
  before update on public.ekstrakurikuler_nilai_harian
  for each row execute function public.set_updated_at();

drop trigger if exists ekstrakurikuler_ujian_set_updated_at
  on public.ekstrakurikuler_ujian;
create trigger ekstrakurikuler_ujian_set_updated_at
  before update on public.ekstrakurikuler_ujian
  for each row execute function public.set_updated_at();

alter table public.ekstrakurikuler_kegiatan     enable row level security;
alter table public.ekstrakurikuler_nilai_harian enable row level security;
alter table public.ekstrakurikuler_ujian        enable row level security;

revoke all on public.ekstrakurikuler_kegiatan,
              public.ekstrakurikuler_nilai_harian,
              public.ekstrakurikuler_ujian
  from anon;
grant select, insert, update, delete
  on public.ekstrakurikuler_kegiatan,
     public.ekstrakurikuler_nilai_harian,
     public.ekstrakurikuler_ujian
  to authenticated;
grant all on public.ekstrakurikuler_kegiatan,
             public.ekstrakurikuler_nilai_harian,
             public.ekstrakurikuler_ujian
  to service_role;

-- Kegiatan: baca semua akun berprofil (nama kegiatan bukan data
-- pribadi, pola diniyyah_mapel); tulis hanya admin /
-- pengajar_ekstrakurikuler (utama maupun rangkap).
drop policy if exists ekstrakurikuler_kegiatan_baca
  on public.ekstrakurikuler_kegiatan;
create policy ekstrakurikuler_kegiatan_baca
  on public.ekstrakurikuler_kegiatan
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid())));

drop policy if exists ekstrakurikuler_kegiatan_tambah_peran
  on public.ekstrakurikuler_kegiatan;
create policy ekstrakurikuler_kegiatan_tambah_peran
  on public.ekstrakurikuler_kegiatan
  for insert to authenticated
  with check (
    public.punya_peran('admin')
    or public.punya_peran('pengajar_ekstrakurikuler')
  );

drop policy if exists ekstrakurikuler_kegiatan_ubah_peran
  on public.ekstrakurikuler_kegiatan;
create policy ekstrakurikuler_kegiatan_ubah_peran
  on public.ekstrakurikuler_kegiatan
  for update to authenticated
  using (
    public.punya_peran('admin')
    or public.punya_peran('pengajar_ekstrakurikuler')
  )
  with check (
    public.punya_peran('admin')
    or public.punya_peran('pengajar_ekstrakurikuler')
  );

drop policy if exists ekstrakurikuler_kegiatan_hapus_peran
  on public.ekstrakurikuler_kegiatan;
create policy ekstrakurikuler_kegiatan_hapus_peran
  on public.ekstrakurikuler_kegiatan
  for delete to authenticated
  using (
    public.punya_peran('admin')
    or public.punya_peran('pengajar_ekstrakurikuler')
  );

-- Nilai harian: baca staf / wali anaknya; tulis hanya admin /
-- pengajar_ekstrakurikuler dengan pengisi = dirinya sendiri
-- (ubah/hapus: admin atau pengisi asal yang masih memegang peran).
drop policy if exists ekstrakurikuler_nilai_baca
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_baca
  on public.ekstrakurikuler_nilai_harian
  for select to authenticated
  using (public.boleh_lihat_santri(santri_id));

drop policy if exists ekstrakurikuler_nilai_tambah_peran
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_tambah_peran
  on public.ekstrakurikuler_nilai_harian
  for insert to authenticated
  with check (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_nilai_ubah
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_ubah
  on public.ekstrakurikuler_nilai_harian
  for update to authenticated
  using (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  )
  with check (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  );

drop policy if exists ekstrakurikuler_nilai_hapus
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_hapus
  on public.ekstrakurikuler_nilai_harian
  for delete to authenticated
  using (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  );

-- Nilai ujian: pola yang sama dengan nilai harian.
drop policy if exists ekstrakurikuler_ujian_baca
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_baca
  on public.ekstrakurikuler_ujian
  for select to authenticated
  using (public.boleh_lihat_santri(santri_id));

drop policy if exists ekstrakurikuler_ujian_tambah_peran
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_tambah_peran
  on public.ekstrakurikuler_ujian
  for insert to authenticated
  with check (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_ujian_ubah
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_ubah
  on public.ekstrakurikuler_ujian
  for update to authenticated
  using (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  )
  with check (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  );

drop policy if exists ekstrakurikuler_ujian_hapus
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_hapus
  on public.ekstrakurikuler_ujian
  for delete to authenticated
  using (
    (public.punya_peran('admin')
     or public.punya_peran('pengajar_ekstrakurikuler'))
    and (public.apakah_admin() or pengisi_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- 3) Policy tulis lama memakai punya_peran (peran rangkap).
--    Restrictive dari 20261109022431, permissive insert dari
--    0005_peran_tulis, kehadiran_ubah dari audit 20261109014956, dan
--    tulis diniyyah_mapel dari 20261121150000.
-- ---------------------------------------------------------------------

-- hifzh_setoran (restrictive)
drop policy if exists hifzh_setoran_peran_insert on public.hifzh_setoran;
create policy hifzh_setoran_peran_insert on public.hifzh_setoran
  as restrictive for insert to authenticated
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));
drop policy if exists hifzh_setoran_peran_update on public.hifzh_setoran;
create policy hifzh_setoran_peran_update on public.hifzh_setoran
  as restrictive for update to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'))
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));
drop policy if exists hifzh_setoran_peran_delete on public.hifzh_setoran;
create policy hifzh_setoran_peran_delete on public.hifzh_setoran
  as restrictive for delete to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));

-- hifzh_ujian (restrictive)
drop policy if exists hifzh_ujian_peran_insert on public.hifzh_ujian;
create policy hifzh_ujian_peran_insert on public.hifzh_ujian
  as restrictive for insert to authenticated
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));
drop policy if exists hifzh_ujian_peran_update on public.hifzh_ujian;
create policy hifzh_ujian_peran_update on public.hifzh_ujian
  as restrictive for update to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'))
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));
drop policy if exists hifzh_ujian_peran_delete on public.hifzh_ujian;
create policy hifzh_ujian_peran_delete on public.hifzh_ujian
  as restrictive for delete to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'));

-- diniyyah_nilai_harian (restrictive)
drop policy if exists diniyyah_nilai_harian_peran_insert
  on public.diniyyah_nilai_harian;
create policy diniyyah_nilai_harian_peran_insert
  on public.diniyyah_nilai_harian
  as restrictive for insert to authenticated
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists diniyyah_nilai_harian_peran_update
  on public.diniyyah_nilai_harian;
create policy diniyyah_nilai_harian_peran_update
  on public.diniyyah_nilai_harian
  as restrictive for update to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'))
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists diniyyah_nilai_harian_peran_delete
  on public.diniyyah_nilai_harian;
create policy diniyyah_nilai_harian_peran_delete
  on public.diniyyah_nilai_harian
  as restrictive for delete to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));

-- diniyyah_ujian (restrictive)
drop policy if exists diniyyah_ujian_peran_insert on public.diniyyah_ujian;
create policy diniyyah_ujian_peran_insert on public.diniyyah_ujian
  as restrictive for insert to authenticated
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists diniyyah_ujian_peran_update on public.diniyyah_ujian;
create policy diniyyah_ujian_peran_update on public.diniyyah_ujian
  as restrictive for update to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'))
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists diniyyah_ujian_peran_delete on public.diniyyah_ujian;
create policy diniyyah_ujian_peran_delete on public.diniyyah_ujian
  as restrictive for delete to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));

-- kehadiran (restrictive insert): sesi ekstrakurikuler untuk
-- pengajar_ekstrakurikuler, utama maupun rangkap.
drop policy if exists kehadiran_peran_insert on public.kehadiran;
create policy kehadiran_peran_insert on public.kehadiran
  as restrictive for insert to authenticated
  with check (
    public.apakah_admin()
    or (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
    or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
    or (public.punya_peran('pengajar_ekstrakurikuler')
        and sesi_jenis = 'ekstrakurikuler')
  );

-- Policy permissive insert modul inti (0005): tanpa ini pengajar
-- rangkap/ekstrakurikuler tetap tertahan walau restrictive lolos.
drop policy if exists setoran_tambah_peran on public.hifzh_setoran;
create policy setoran_tambah_peran on public.hifzh_setoran
  for insert to authenticated
  with check (
    (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'))
    and penyimak_id = auth.uid()
  );

drop policy if exists ujian_hifzh_tambah_peran on public.hifzh_ujian;
create policy ujian_hifzh_tambah_peran on public.hifzh_ujian
  for insert to authenticated
  with check (
    (public.punya_peran('admin') or public.punya_peran('pengajar_hifzh'))
    and penguji_id = auth.uid()
  );

drop policy if exists nilai_harian_tambah_peran
  on public.diniyyah_nilai_harian;
create policy nilai_harian_tambah_peran on public.diniyyah_nilai_harian
  for insert to authenticated
  with check (
    (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'))
    and pengisi_id = auth.uid()
  );

drop policy if exists ujian_diniyyah_tambah_peran on public.diniyyah_ujian;
create policy ujian_diniyyah_tambah_peran on public.diniyyah_ujian
  for insert to authenticated
  with check (
    (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'))
    and pengisi_id = auth.uid()
  );

drop policy if exists kehadiran_tambah_peran on public.kehadiran;
create policy kehadiran_tambah_peran on public.kehadiran
  for insert to authenticated
  with check (
    pengisi_id = auth.uid()
    and (
      public.apakah_admin()
      or (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    )
  );

-- kehadiran_ubah (audit 20261109014956) + sesi ekstrakurikuler.
drop policy if exists kehadiran_ubah on public.kehadiran;
create policy kehadiran_ubah on public.kehadiran
  for update to authenticated
  using (
    public.apakah_admin()
    or (pengisi_id = (select auth.uid()) and (
      (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    ))
  )
  with check (
    public.apakah_admin()
    or (pengisi_id = (select auth.uid()) and (
      (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    ))
  );

-- Tulis daftar mapel diniyyah ikut peran rangkap.
drop policy if exists mapel_tambah_peran on public.diniyyah_mapel;
create policy mapel_tambah_peran on public.diniyyah_mapel
  for insert to authenticated
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists mapel_ubah_peran on public.diniyyah_mapel;
create policy mapel_ubah_peran on public.diniyyah_mapel
  for update to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'))
  with check (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));
drop policy if exists mapel_hapus_peran on public.diniyyah_mapel;
create policy mapel_hapus_peran on public.diniyyah_mapel
  for delete to authenticated
  using (public.punya_peran('admin') or public.punya_peran('pengajar_diniyyah'));

-- ---------------------------------------------------------------------
-- 4) pastikan_profil_wali + sinkron nomor WhatsApp wali.
--    Definisi terakhir: 20261109014956 (private.profil_wali_
--    terverifikasi + private/public.pastikan_profil_wali). Pemicu
--    siapkan_profil_wali pada auth.users dari migrasi itu tetap
--    memakai profil_wali_terverifikasi versi baru di bawah.
--    Nomor dari metadata hanya MENGISI yang masih kosong, tidak
--    menimpa nomor yang kemudian diubah wali/admin di profil.
-- ---------------------------------------------------------------------
create or replace function private.profil_wali_terverifikasi(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  u auth.users;
  v_nomor text;
begin
  select * into u from auth.users where id = p_id;
  if not found or u.email_confirmed_at is null then
    raise exception 'Konfirmasikan email sebelum melengkapi profil.'
      using errcode = '42501';
  end if;
  if coalesce(u.raw_app_meta_data ->> 'profil_dikelola_admin', 'false') = 'true' then
    return;
  end if;

  v_nomor := private.normalisasi_nomor_whatsapp(
    u.raw_user_meta_data ->> 'nomor_whatsapp'
  );

  insert into public.profiles (id, nama, peran, nomor_whatsapp)
  values (
    u.id,
    coalesce(nullif(left(btrim(u.raw_user_meta_data ->> 'nama'), 120), ''),
             'Wali Santri'),
    'wali',
    v_nomor
  )
  on conflict (id) do update
    set nomor_whatsapp = excluded.nomor_whatsapp
    where public.profiles.nomor_whatsapp is null
      and excluded.nomor_whatsapp is not null;

  -- Bila wali ternyata sudah tertaut santri, nomor langsung aktif
  -- untuk notifikasi.
  perform private.sinkron_wali_whatsapp(u.id);
end;
$$;
revoke all on function private.profil_wali_terverifikasi(uuid)
  from public, anon, authenticated;

create or replace function private.pastikan_profil_wali()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nomor text;
begin
  if auth.uid() is null then
    raise exception 'Masuk terlebih dahulu.' using errcode = '42501';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid()) then
    -- Profil sudah ada: lengkapi nomor WhatsApp dari metadata
    -- pendaftaran bila masih kosong, lalu sinkronkan ke
    -- wali_whatsapp bila sudah tertaut santri. Best-effort, tidak
    -- menggagalkan masuk hanya karena metadata/email.
    select private.normalisasi_nomor_whatsapp(
             u.raw_user_meta_data ->> 'nomor_whatsapp')
      into v_nomor
      from auth.users u
     where u.id = auth.uid();
    if v_nomor is not null then
      update public.profiles
         set nomor_whatsapp = v_nomor
       where id = auth.uid()
         and nomor_whatsapp is null;
    end if;
    perform private.sinkron_wali_whatsapp(auth.uid());
    return true;
  end if;

  perform private.profil_wali_terverifikasi(auth.uid());
  return exists (select 1 from public.profiles where id = auth.uid());
end;
$$;
revoke all on function private.pastikan_profil_wali() from public, anon;
grant execute on function private.pastikan_profil_wali() to authenticated;

create or replace function public.pastikan_profil_wali()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.pastikan_profil_wali();
$$;
revoke all on function public.pastikan_profil_wali() from public, anon;
grant execute on function public.pastikan_profil_wali() to authenticated;

-- Penautan wali ke santri: nomor yang sudah ada di profil langsung
-- di-upsert ke wali_whatsapp agar notifikasi aktif tanpa admin
-- menyalin nomor manual.
create or replace function public.wali_santri_sinkron_whatsapp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sinkron_wali_whatsapp(new.profile_id);
  return new;
end;
$$;

drop trigger if exists wali_santri_sinkron_whatsapp_trg on public.wali_santri;
create trigger wali_santri_sinkron_whatsapp_trg
  after insert or update of profile_id on public.wali_santri
  for each row execute function public.wali_santri_sinkron_whatsapp();

-- Wali mengganti/mengosongkan nomor di profilnya: wali_whatsapp
-- mengikuti (kosong = notifikasi berhenti).
create or replace function public.profiles_sinkron_whatsapp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and old.nomor_whatsapp is not null
     and new.nomor_whatsapp is null then
    delete from public.wali_whatsapp where profile_id = new.id;
    return new;
  end if;
  perform private.sinkron_wali_whatsapp(new.id);
  return new;
end;
$$;

drop trigger if exists profiles_sinkron_whatsapp_trg on public.profiles;
create trigger profiles_sinkron_whatsapp_trg
  after insert or update of nomor_whatsapp on public.profiles
  for each row execute function public.profiles_sinkron_whatsapp();

-- ---------------------------------------------------------------------
-- 5) Notifikasi WhatsApp ekstrakurikuler.
-- ---------------------------------------------------------------------

-- Jenis antrean baru (daftar lama dari 20261219160000 + dua jenis
-- ekstrakurikuler).
alter table public.antrean_whatsapp
  drop constraint if exists antrean_whatsapp_jenis_check;
alter table public.antrean_whatsapp
  add constraint antrean_whatsapp_jenis_check check (jenis in (
    'setoran', 'kehadiran', 'uji', 'perizinan', 'penilaian',
    'ujian_diniyyah', 'ujian_hifzh', 'tagihan', 'pembayaran',
    'catatan', 'kesehatan', 'olahraga', 'informasi', 'kalender',
    'rekap', 'penilaian_ekstrakurikuler', 'ujian_ekstrakurikuler'
  ));

-- wa_kirim_santri versi 20261219190000 + judul dua jenis baru.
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
        when 'penilaian_ekstrakurikuler'
          then 'NOTIFIKASI PENILAIAN EKSTRAKURIKULER'
        when 'ujian_ekstrakurikuler' then 'UJIAN EKSTRAKURIKULER'
        else 'NOTIFIKASI' end)
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.profiles pr on pr.id = ws.profile_id
  where ws.santri_id = p_santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;
end;
$$;

-- Kehadiran versi 20261219190000 + label sesi ekstrakurikuler.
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

-- Penilaian harian ekstrakurikuler: pola antrekan_whatsapp_penilaian
-- (kegiatan berperan sebagai mapel).
create or replace function public.antrekan_whatsapp_penilaian_ekstrakurikuler()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_rincian text;
begin
  if tg_op = 'UPDATE' and new.nilai = old.nilai
     and new.kegiatan = old.kegiatan then
    return new;
  end if;
  v_rincian :=
    '✅ *Nilai:* *' || trim(to_char(new.nilai, 'FM999990.99')) || '*' || chr(10) ||
    '📚 *Topik:* -' || chr(10) ||
    '📝 *Ringkasan Materi:* -' || chr(10) ||
    '_Guru Pencatat: ' || public.wa_nama_profil(new.pengisi_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'penilaian_ekstrakurikuler',
    md5(new.id::text || ':' || new.nilai::text)::uuid,
    'penilaian ekstrakurikuler ananda dalam kegiatan ' || new.kegiatan ||
      ' pada tanggal ' || public.wa_tanggal_lengkap(new.tanggal), v_rincian);
  return new;
end;
$$;

drop trigger if exists penilaian_ekstrakurikuler_antre_whatsapp
  on public.ekstrakurikuler_nilai_harian;
create trigger penilaian_ekstrakurikuler_antre_whatsapp
  after insert or update of nilai, kegiatan
  on public.ekstrakurikuler_nilai_harian
  for each row
  execute function public.antrekan_whatsapp_penilaian_ekstrakurikuler();

-- Ujian ekstrakurikuler: pola antrekan_whatsapp_ujian_diniyyah
-- (kegiatan berperan sebagai mapel).
create or replace function public.antrekan_whatsapp_ujian_ekstrakurikuler()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_semester text; v_rincian text;
begin
  if tg_op = 'UPDATE' and new.nilai = old.nilai
     and new.kegiatan = old.kegiatan then
    return new;
  end if;
  select nama into v_semester from public.semester where id = new.semester_id;
  v_rincian :=
    '*Semester:* ' || coalesce(v_semester, '-') || chr(10) ||
    '✅ *Nilai Ujian:* *' || trim(to_char(new.nilai, 'FM999990.99')) || '*' || chr(10) ||
    '📚 *Topik:* -' || chr(10) ||
    '📝 *Ringkasan Materi:* -' || chr(10) ||
    '_Guru Pencatat: ' || public.wa_nama_profil(new.pengisi_id) || '_' || chr(10) ||
    '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'ujian_ekstrakurikuler',
    md5(new.id::text || ':' || new.nilai::text)::uuid,
    'hasil ujian ekstrakurikuler ananda dalam kegiatan ' || new.kegiatan ||
      ' pada tanggal ' ||
      public.wa_tanggal_lengkap((new.created_at at time zone 'Asia/Jakarta')::date),
    v_rincian);
  return new;
end;
$$;

drop trigger if exists ujian_ekstrakurikuler_antre_whatsapp
  on public.ekstrakurikuler_ujian;
create trigger ujian_ekstrakurikuler_antre_whatsapp
  after insert or update of nilai, kegiatan
  on public.ekstrakurikuler_ujian
  for each row
  execute function public.antrekan_whatsapp_ujian_ekstrakurikuler();

-- ---------------------------------------------------------------------
-- Hak eksekusi fungsi.
-- ---------------------------------------------------------------------
revoke all on function public.punya_peran(public.peran) from public, anon;
grant execute on function public.punya_peran(public.peran) to authenticated;

revoke execute on function public.apakah_admin(), public.apakah_staff()
  from public, anon;
grant execute on function public.apakah_admin(), public.apakah_staff()
  to authenticated;

-- Fungsi pemicu tidak untuk dipanggil langsung dari klien.
revoke execute on function
  public.profiles_jaga_peran(),
  public.wali_santri_sinkron_whatsapp(),
  public.profiles_sinkron_whatsapp(),
  public.antrekan_whatsapp_penilaian_ekstrakurikuler(),
  public.antrekan_whatsapp_ujian_ekstrakurikuler()
  from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
