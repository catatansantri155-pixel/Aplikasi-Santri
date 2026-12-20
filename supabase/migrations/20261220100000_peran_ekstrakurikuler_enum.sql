-- =====================================================================
-- 20261220100000_peran_ekstrakurikuler_enum.sql
-- Nilai enum baru untuk modul ekstrakurikuler:
--   * public.peran      + 'pengajar_ekstrakurikuler'
--   * public.sesi_jenis + 'ekstrakurikuler' (sesi kehadiran)
--
-- SENGAJA TANPA begin/commit: nilai enum yang baru ditambahkan tidak
-- boleh dipakai di transaksi yang sama, jadi file ini hanya menambah
-- nilai dan migrasi berikutnya
-- (20261220100100_ekstrakurikuler_rangkap_wali_wa.sql) yang memakai
-- nilai tersebut. Idempoten lewat IF NOT EXISTS.
-- =====================================================================

alter type public.peran add value if not exists 'pengajar_ekstrakurikuler';
alter type public.sesi_jenis add value if not exists 'ekstrakurikuler';

notify pgrst, 'reload schema';
