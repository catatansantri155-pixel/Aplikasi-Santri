-- Arsip kredensial akun staf (perintah user 21 Nov 2026):
-- saat admin membuat akun staf (pengajar hifzh, pengajar diniyyah,
-- musyrif, atau wali yang dibuatkan) lewat route /api/admin/buat-akun,
-- email + kata sandi AWAL akun itu dicatat ke tabel ini agar tidak
-- hilang bila admin lupa atau tidak sengaja keluar halaman sebelum
-- menyerahkan kredensial ke pemilik akun.
--
-- KEAMANAN:
-- - Tabel ini menyimpan kata sandi sebagai teks biasa SESUAI
--   permintaan pemilik aplikasi (arsip sandi awal untuk dibagikan ke
--   staf). Karena itu aksesnya dikunci paling ketat di aplikasi ini:
--   RLS aktif dan HANYA peran admin yang boleh select / insert /
--   delete; peran lain (termasuk pemilik akun yang bersangkutan)
--   tidak dapat membaca satu baris pun. Tidak ada hak update —
--   entri arsip tidak dapat diubah, hanya ditambah dan dihapus.
-- - Yang tersimpan adalah sandi AWAL saat akun dibuat. Bila pemilik
--   akun mengganti sandinya sendiri, arsip TIDAK ikut berubah.
-- - Pencatatan dilakukan route server dengan kunci layanan; bila
--   pencatatan gagal, pembuatan akun tetap berhasil dan admin diberi
--   tahu lewat respons route (arsipTercatat: false).
--
-- Migrasi ini ADITIF: satu tabel baru, tidak menyentuh tabel lain.

create table public.arsip_kredensial (
  id uuid primary key default gen_random_uuid(),
  -- Akun yang dibuat; null bila profilnya kelak dihapus (arsip
  -- riwayat pembuatan tetap terbaca) atau pada mode data lama.
  profile_id uuid references public.profiles (id) on delete set null,
  nama text not null check (char_length(btrim(nama)) between 1 and 200),
  email text not null check (char_length(btrim(email)) between 3 and 320),
  sandi text not null check (char_length(sandi) between 1 and 200),
  peran text not null check (
    peran in ('pengajar_hifzh', 'pengajar_diniyyah', 'musyrif', 'wali')
  ),
  created_at timestamptz not null default now()
);

alter table public.arsip_kredensial enable row level security;

revoke all on public.arsip_kredensial from anon, authenticated;
grant select on public.arsip_kredensial to authenticated;
grant insert (profile_id, nama, email, sandi, peran)
  on public.arsip_kredensial to authenticated;
grant delete on public.arsip_kredensial to authenticated;
grant all on public.arsip_kredensial to service_role;

-- Baca: HANYA admin (pola public.peran_saya()).
create policy arsip_baca_admin on public.arsip_kredensial
  for select to authenticated
  using (public.peran_saya() = 'admin');

-- Tambah: HANYA admin (pencatatan utama berjalan di server dengan
-- kunci layanan; policy ini menutup jalur klien untuk peran lain).
create policy arsip_tambah_admin on public.arsip_kredensial
  for insert to authenticated
  with check (public.peran_saya() = 'admin');

-- Hapus: HANYA admin.
create policy arsip_hapus_admin on public.arsip_kredensial
  for delete to authenticated
  using (public.peran_saya() = 'admin');

create index arsip_kredensial_created_idx
  on public.arsip_kredensial (created_at desc);

comment on table public.arsip_kredensial is
  'Arsip email + kata sandi AWAL akun staf yang dibuat admin (perintah user 21 Nov 2026). Hanya admin yang boleh membaca/menambah/menghapus (RLS peran_saya() = admin). Sandi tersimpan teks biasa atas keputusan pemilik; arsip tidak berubah bila pemilik akun mengganti sandinya sendiri.';

notify pgrst, 'reload schema';
