-- Ujian Hafalan multi-setoran (21 Des 2026): satu juz disetor beberapa
-- kali, tiap sesi punya halaman awal-akhir (estafet penyimak) dan
-- RG/KK/KB sendiri. Rincian sesi disimpan di kolom setoran (jsonb);
-- kolom halaman/rg/kk/kb tetap rekap totalnya, jadi pemicu hasil,
-- laporan, dan notifikasi WhatsApp lama tidak berubah.
alter table public.hifzh_ujian
  add column if not exists setoran jsonb not null default '[]'::jsonb;

comment on column public.hifzh_ujian.setoran is
  'Rincian sesi setoran ujian satu juz: [{halamanAwal, halamanAkhir, rg, kk, kb}]. halaman/rg/kk/kb adalah rekap total seluruh sesi.';

notify pgrst, 'reload schema';
