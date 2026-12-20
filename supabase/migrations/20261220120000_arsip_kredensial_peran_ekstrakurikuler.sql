-- Perbaikan bug arsip kredensial (20 Des 2026): setiap admin membuat
-- akun pengajar ekstrakurikuler, pencatatan ke arsip_kredensial gagal
-- (kotak merah "kredensialnya GAGAL dicatat ke arsip") karena check
-- constraint peran pada migrasi 20261121150200 belum mengenal peran
-- baru 'pengajar_ekstrakurikuler' (ditambahkan 20 Des 2026).
-- Migrasi ini hanya memperluas constraint itu; idempoten.

begin;

alter table public.arsip_kredensial
  drop constraint if exists arsip_kredensial_peran_check;

alter table public.arsip_kredensial
  add constraint arsip_kredensial_peran_check check (
    peran in (
      'pengajar_hifzh',
      'pengajar_diniyyah',
      'pengajar_ekstrakurikuler',
      'musyrif',
      'wali'
    )
  );

commit;

notify pgrst, 'reload schema';
