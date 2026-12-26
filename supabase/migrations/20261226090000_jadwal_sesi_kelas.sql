-- Slot jadwal per kelas (usul user 26 Des 2026).
--
-- Hifzh, Diniyyah, dan Ekstrakurikuler bisa berbeda antar kelas pada
-- jam yang sama (mis. Ba'da Zhuhur Kelas 2 Akhlaq, Kelas 3 Nahwu),
-- jadi slot jadwal_sesi kini boleh menunjuk satu kelas.
--
-- - Kolom `kelas_id` boleh kosong: slot lama dan slot umum berlaku
--   untuk semua kelas, persis perilaku sebelumnya.
-- - Kehadiran menyaring pilihan slot menurut kelas terpilih ditambah
--   slot semua kelas; penautan pengajar-kelas dan RLS tidak berubah.
-- Idempoten: aman dijalankan ulang.

alter table public.jadwal_sesi
  add column if not exists kelas_id uuid
    references public.kelas (id) on delete set null;

comment on column public.jadwal_sesi.kelas_id is
  'Kelas pemilik slot ini; kosong berarti slot berlaku untuk semua kelas.';

create index if not exists idx_jadwal_sesi_kelas
  on public.jadwal_sesi (kelas_id);
