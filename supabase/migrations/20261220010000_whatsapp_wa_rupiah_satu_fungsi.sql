-- =====================================================================
-- 20261220010000_whatsapp_wa_rupiah_satu_fungsi.sql
-- Perbaikan bug terima pembayaran SPP 20 Des 2026:
--   "function public.wa_rupiah(integer) is not unique"
--
-- Akar masalah: ada dua overload wa_rupiah(bigint) dari migrasi
-- 20261219160000 dan wa_rupiah(numeric) dari patch 20261219170000.
-- Pemanggil dengan literal integer, mis. wa_rupiah(0) pada cabang
-- "sisa tagihan lunas" di antrekan_whatsapp_pembayaran(), cocok ke
-- kedua overload (integer -> bigint dan integer -> numeric sama-sama
-- implisit) sehingga Postgres menolaknya sebagai ambigu dan transaksi
-- konfirmasi pembayaran ikut gagal.
--
-- Perbaikan: satu fungsi kanonis wa_rupiah(numeric). Semua pemanggil
-- yang ada terkonversi implisit ke numeric:
--   - new.nominal / v_sisa (bigint)  -> numeric
--   - literal 0 (integer)            -> numeric
--   - coalesce(sum(sisa), 0) rekap   -> numeric (sudah numeric)
-- Jadi trigger tagihan, pembayaran, dan rekap tetap jalan tanpa
-- mengubah satu pun fungsi pemanggil.
-- =====================================================================

begin;

-- Fungsi kanonis mandiri (tidak lagi memanggil overload bigint).
create or replace function public.wa_rupiah(p_nominal numeric)
returns text language sql immutable
as $$
  select 'Rp' || regexp_replace(round(p_nominal)::bigint::text,
                                 '(\d)(?=(\d{3})+$)', '\1.', 'g');
$$;

-- Hapus overload bigint penyebab ambiguitas.
drop function if exists public.wa_rupiah(bigint);

commit;

notify pgrst, 'reload schema';
