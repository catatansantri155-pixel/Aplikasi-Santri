-- Audit Area E 27 Des 2026: UI PenerimaInformasi menawarkan sasaran
-- peran Pengajar Ekstrakurikuler (SEMUA_PERAN), tetapi check lama
-- (20261106043815) belum memuat peran itu sehingga simpan gagal.
-- Idempoten; BELUM diterapkan ke database mana pun dari audit lokal.
begin;
alter table public.informasi_pondok
  drop constraint if exists informasi_pondok_sasaran_peran_check;
alter table public.informasi_pondok
  add constraint informasi_pondok_sasaran_peran_check
  check (sasaran_peran in ('admin','pengajar_hifzh','pengajar_diniyyah',
    'pengajar_ekstrakurikuler','musyrif','wali'));
commit;
notify pgrst, 'reload schema';
