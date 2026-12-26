-- Ujian Hifzh estafet antar-penyimak (bug 27 Des 2026).
--
-- Desain multi-setoran: satu juz diuji estafet oleh beberapa
-- penyimak, jadi kelanjutannya harus bisa disimpan pengajar hifzh
-- lain yang tertaut kelas santri itu, bukan hanya penguji pertama.
-- Policy lama ujian_hifzh_ubah (0003_rls.sql) hanya meloloskan
-- admin atau penguji_id = auth.uid(), sehingga update pengajar
-- lain kena 0 baris dan tampak "tidak tersimpan".
--
-- Policy RESTRICTIVE kelas (ujian_hifzh_kelas_update, migrasi
-- penautan pengajar-kelas) tidak disentuh dan tetap berlaku.
-- Hapus tetap pemilik/admin (ujian_hifzh_hapus tidak diubah).
-- Idempoten: aman dijalankan ulang.

drop policy if exists ujian_hifzh_ubah on public.hifzh_ujian;
create policy ujian_hifzh_ubah on public.hifzh_ujian
  for update to authenticated
  using (
    public.apakah_admin()
    or (
      public.punya_peran('pengajar_hifzh')
      and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh')
    )
  )
  with check (
    public.apakah_admin()
    or (
      public.punya_peran('pengajar_hifzh')
      and public.tertaut_kelas_santri(santri_id, 'pengajar_hifzh')
    )
  );
