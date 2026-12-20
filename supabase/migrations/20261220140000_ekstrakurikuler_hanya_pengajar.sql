-- =====================================================================
-- Ekstrakurikuler hanya diisi pengajarnya (perintah user 20 Des 2026):
-- "biar yang ngisi tuh hanya dia, admin gak bisa".
--
-- Sebelumnya RLS nilai harian, nilai ujian, dan kehadiran sesi
-- ekstrakurikuler masih mengizinkan admin menulis (warisan pola
-- admin + pengajar), walau tampilan admin sudah mode pantauan.
-- Migrasi ini (idempoten, aman dijalankan ulang) menegakkan aturan
-- yang sama di database:
-- 1. ekstrakurikuler_nilai_harian & ekstrakurikuler_ujian:
--    tambah/ubah/hapus HANYA pengajar_ekstrakurikuler (peran utama
--    maupun tambahan/rangkap) dengan pengisi_id = dirinya sendiri.
--    Admin hanya membaca (mode pantauan). Akun admin yang juga
--    memegang peran tambahan pengajar_ekstrakurikuler tetap bisa
--    mengisi dalam kapasitas pengajarnya.
-- 2. kehadiran sesi 'ekstrakurikuler': tambah hanya pengajar
--    ekstrakurikuler; ubah/hapus langsung hanya pengajar
--    ekstrakurikuler pengisi asal. Sesi hifzh/diniyyah tidak
--    berubah. Revisi status kehadiran oleh admin lewat RPC
--    revisi_kehadiran() (security definer, alasan wajib, tercatat
--    di log) tetap jalan sebagai jalur koreksi resmi.
-- 3. Daftar kegiatan (ekstrakurikuler_kegiatan) tidak berubah:
--    data induk yang tetap boleh dikelola admin/pengajar.
-- Modul lain (hifzh, diniyyah, catatan, olahraga) tidak disentuh.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Nilai harian ekstrakurikuler: tulis hanya pengajarnya.
-- ---------------------------------------------------------------------
drop policy if exists ekstrakurikuler_nilai_tambah_peran
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_tambah_peran
  on public.ekstrakurikuler_nilai_harian
  for insert to authenticated
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_nilai_ubah
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_ubah
  on public.ekstrakurikuler_nilai_harian
  for update to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  )
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_nilai_hapus
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_hapus
  on public.ekstrakurikuler_nilai_harian
  for delete to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

-- Penjaga restrictive: tidak ada policy permissive lain (sekarang
-- maupun kelak) yang bisa membuka tulis nilai harian untuk admin.
drop policy if exists ekstrakurikuler_nilai_hanya_pengajar_insert
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_hanya_pengajar_insert
  on public.ekstrakurikuler_nilai_harian
  as restrictive for insert to authenticated
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );
drop policy if exists ekstrakurikuler_nilai_hanya_pengajar_update
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_hanya_pengajar_update
  on public.ekstrakurikuler_nilai_harian
  as restrictive for update to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  )
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );
drop policy if exists ekstrakurikuler_nilai_hanya_pengajar_delete
  on public.ekstrakurikuler_nilai_harian;
create policy ekstrakurikuler_nilai_hanya_pengajar_delete
  on public.ekstrakurikuler_nilai_harian
  as restrictive for delete to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

-- ---------------------------------------------------------------------
-- 2) Nilai ujian ekstrakurikuler: pola yang sama.
-- ---------------------------------------------------------------------
drop policy if exists ekstrakurikuler_ujian_tambah_peran
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_tambah_peran
  on public.ekstrakurikuler_ujian
  for insert to authenticated
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_ujian_ubah
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_ubah
  on public.ekstrakurikuler_ujian
  for update to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  )
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_ujian_hapus
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_hapus
  on public.ekstrakurikuler_ujian
  for delete to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

drop policy if exists ekstrakurikuler_ujian_hanya_pengajar_insert
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_hanya_pengajar_insert
  on public.ekstrakurikuler_ujian
  as restrictive for insert to authenticated
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );
drop policy if exists ekstrakurikuler_ujian_hanya_pengajar_update
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_hanya_pengajar_update
  on public.ekstrakurikuler_ujian
  as restrictive for update to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  )
  with check (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );
drop policy if exists ekstrakurikuler_ujian_hanya_pengajar_delete
  on public.ekstrakurikuler_ujian;
create policy ekstrakurikuler_ujian_hanya_pengajar_delete
  on public.ekstrakurikuler_ujian
  as restrictive for delete to authenticated
  using (
    public.punya_peran('pengajar_ekstrakurikuler')
    and pengisi_id = auth.uid()
  );

-- ---------------------------------------------------------------------
-- 3) Kehadiran sesi ekstrakurikuler: admin tidak lagi bisa mengisi.
--    Sesi hifzh/diniyyah persis seperti sebelumnya.
-- ---------------------------------------------------------------------
drop policy if exists kehadiran_peran_insert on public.kehadiran;
create policy kehadiran_peran_insert on public.kehadiran
  as restrictive for insert to authenticated
  with check (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
    or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
    or (public.punya_peran('pengajar_ekstrakurikuler')
        and sesi_jenis = 'ekstrakurikuler')
  );

drop policy if exists kehadiran_tambah_peran on public.kehadiran;
create policy kehadiran_tambah_peran on public.kehadiran
  for insert to authenticated
  with check (
    pengisi_id = auth.uid()
    and (
      (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
      or (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    )
  );

-- Ubah langsung: sesi ekstrakurikuler hanya pengajar pengisi asal.
-- Admin mengoreksi status lewat RPC revisi_kehadiran() (berlog),
-- bukan ubah langsung. Sesi lain tidak berubah.
drop policy if exists kehadiran_ubah on public.kehadiran;
create policy kehadiran_ubah on public.kehadiran
  for update to authenticated
  using (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (pengisi_id = (select auth.uid()) and (
      (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    ))
  )
  with check (
    (public.apakah_admin() and sesi_jenis <> 'ekstrakurikuler')
    or (pengisi_id = (select auth.uid()) and (
      (public.punya_peran('pengajar_hifzh') and sesi_jenis = 'hifzh')
      or (public.punya_peran('pengajar_diniyyah') and sesi_jenis = 'diniyyah')
      or (public.punya_peran('pengajar_ekstrakurikuler')
          and sesi_jenis = 'ekstrakurikuler')
    ))
  );

-- Hapus langsung sesi ekstrakurikuler: penjaga restrictive agar
-- policy hapus admin lama tidak membuka sesi ini untuk admin.
drop policy if exists kehadiran_ekstrakurikuler_hanya_pengajar_delete
  on public.kehadiran;
create policy kehadiran_ekstrakurikuler_hanya_pengajar_delete
  on public.kehadiran
  as restrictive for delete to authenticated
  using (
    sesi_jenis <> 'ekstrakurikuler'
    or (
      public.punya_peran('pengajar_ekstrakurikuler')
      and pengisi_id = auth.uid()
    )
  );

commit;

notify pgrst, 'reload schema';
