-- Mata pelajaran diniyyah terkelola (perintah user 21 Nov 2026):
-- daftar mapel tidak lagi hardcoded di aplikasi. Admin & pengajar
-- diniyyah dapat menambah/mengubah/menghapus mapel dari dalam
-- aplikasi; peran lain hanya membaca daftarnya.
--
-- Nilai harian & ujian tetap menyimpan mapel sebagai TEKS seperti
-- semula (tidak ada perubahan skema pada tabel nilai): penjagaan
-- "mapel yang sudah memiliki nilai tidak dapat diganti nama /
-- dihapus" ditegakkan di lapisan data aplikasi, dan status aktif
-- menjadi jalan aman menonaktifkan mapel tanpa menghapus riwayat.
--
-- Migrasi ini ADITIF: satu tabel baru + benih awal empat mapel yang
-- selama ini menjadi konstanta contoh di aplikasi (Nahwu, Shorof,
-- Fiqih, Tauhid) agar perilaku aplikasi tidak berubah pada hari
-- migrasi dijalankan.

create table public.diniyyah_mapel (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(btrim(nama)) between 1 and 100),
  urutan integer not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nama mapel unik tanpa memandang huruf besar/kecil.
create unique index diniyyah_mapel_nama_unik
  on public.diniyyah_mapel (lower(nama));

alter table public.diniyyah_mapel enable row level security;

revoke all on public.diniyyah_mapel from anon, authenticated;
grant select on public.diniyyah_mapel to authenticated;
grant insert (nama, urutan, aktif) on public.diniyyah_mapel to authenticated;
grant update (nama, urutan, aktif, updated_at) on public.diniyyah_mapel to authenticated;
grant delete on public.diniyyah_mapel to authenticated;
grant all on public.diniyyah_mapel to service_role;

-- Baca: semua akun terdaftar (nama mapel bukan data pribadi; dipakai
-- halaman nilai, detail santri, dan laporan oleh semua peran).
create policy mapel_baca on public.diniyyah_mapel for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid())));

-- Tulis: HANYA admin & pengajar diniyyah (pola 0005_peran_tulis.sql).
create policy mapel_tambah_peran on public.diniyyah_mapel for insert to authenticated
  with check (public.peran_saya() in ('admin', 'pengajar_diniyyah'));
create policy mapel_ubah_peran on public.diniyyah_mapel for update to authenticated
  using (public.peran_saya() in ('admin', 'pengajar_diniyyah'))
  with check (public.peran_saya() in ('admin', 'pengajar_diniyyah'));
create policy mapel_hapus_peran on public.diniyyah_mapel for delete to authenticated
  using (public.peran_saya() in ('admin', 'pengajar_diniyyah'));

create trigger diniyyah_mapel_set_updated_at before update on public.diniyyah_mapel
  for each row execute function public.set_updated_at();

create index diniyyah_mapel_urutan_idx on public.diniyyah_mapel (urutan, nama);

-- Benih awal: empat mapel yang selama ini hardcoded di aplikasi.
insert into public.diniyyah_mapel (nama, urutan) values
  ('Nahwu', 1),
  ('Shorof', 2),
  ('Fiqih', 3),
  ('Tauhid', 4)
on conflict do nothing;

comment on table public.diniyyah_mapel is
  'Daftar mata pelajaran diniyyah terkelola dari aplikasi; tulis hanya admin & pengajar diniyyah. Nilai menyimpan nama mapel sebagai teks — ganti nama/hapus mapel bervalue dijaga di lapisan data; nonaktifkan (aktif=false) adalah jalan aman.';

notify pgrst, 'reload schema';
