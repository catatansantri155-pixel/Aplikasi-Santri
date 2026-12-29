-- Final P5: hardening search_path for pure formatting functions, missing FK indexes,
-- and initplan for auth.uid() without widening or changing policies.
-- No data mutation; existing indexes are preserved.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '45s';
set local search_path = pg_catalog, public, pg_temp;

alter function public.tanggal_indonesia(date) set search_path = pg_catalog, pg_temp;
alter function public.wa_bulan_tahun(date) set search_path = pg_catalog, pg_temp;
alter function public.wa_bungkus(text,text,text,text) set search_path = pg_catalog, pg_temp;
alter function public.wa_hari_tanggal_waktu(timestamp with time zone) set search_path = pg_catalog, pg_temp;
alter function public.wa_hijriah(date,boolean) set search_path = pg_catalog, pg_temp;
alter function public.wa_rupiah(numeric) set search_path = pg_catalog, pg_temp;
alter function public.wa_tanggal_lengkap(date) set search_path = pg_catalog, pg_temp;
alter function public.wa_tanggal_waktu(timestamp with time zone) set search_path = pg_catalog, pg_temp;

create index if not exists "idx_kehadiran_pengisi_id" on "public"."kehadiran" ("pengisi_id");
create index if not exists "idx_kehadiran_log_revisi_diubah_oleh" on "public"."kehadiran_log_revisi" ("diubah_oleh");
create index if not exists "idx_hifzh_setoran_penyimak_id" on "public"."hifzh_setoran" ("penyimak_id");
create index if not exists "idx_hifzh_ujian_penguji_id" on "public"."hifzh_ujian" ("penguji_id");
create index if not exists "idx_hifzh_ujian_semester_id" on "public"."hifzh_ujian" ("semester_id");
create index if not exists "idx_diniyyah_nilai_harian_pengisi_id" on "public"."diniyyah_nilai_harian" ("pengisi_id");
create index if not exists "idx_catatan_musyrif_pelapor_id" on "public"."catatan_musyrif" ("pelapor_id");
create index if not exists "idx_diniyyah_ujian_pengisi_id" on "public"."diniyyah_ujian" ("pengisi_id");
create index if not exists "idx_diniyyah_ujian_semester_id" on "public"."diniyyah_ujian" ("semester_id");
create index if not exists "idx_olahraga_sesi_pengisi_id" on "public"."olahraga_sesi" ("pengisi_id");
create index if not exists "idx_informasi_pondok_created_by" on "public"."informasi_pondok" ("created_by");
create index if not exists "idx_spp_penerbitan_pelaku_id" on "private"."spp_penerbitan" ("pelaku_id");
create index if not exists "idx_arsip_kredensial_profile_id" on "public"."arsip_kredensial" ("profile_id");
create index if not exists "idx_pengaturan_whatsapp_updated_by" on "public"."pengaturan_whatsapp" ("updated_by");
create index if not exists "idx_ekstrakurikuler_nilai_harian_pengisi_id" on "public"."ekstrakurikuler_nilai_harian" ("pengisi_id");
create index if not exists "idx_ekstrakurikuler_ujian_pengisi_id" on "public"."ekstrakurikuler_ujian" ("pengisi_id");
create index if not exists "idx_ekstrakurikuler_ujian_semester_id" on "public"."ekstrakurikuler_ujian" ("semester_id");
create index if not exists "idx_pengajar_kelas_kelas_id" on "public"."pengajar_kelas" ("kelas_id");
create index if not exists "idx_antrean_whatsapp_santri_id" on "public"."antrean_whatsapp" ("santri_id");
create index if not exists "idx_antrean_whatsapp_wali_profile_id" on "public"."antrean_whatsapp" ("wali_profile_id");

alter policy "profiles_baca" on "public"."profiles"
  using (((id = (select auth.uid())) OR apakah_staff()));
alter policy "profiles_ubah" on "public"."profiles"
  using (((id = (select auth.uid())) OR apakah_admin()))
  with check (((id = (select auth.uid())) OR apakah_admin()));
alter policy "kelas_baca" on "public"."kelas"
  using (((select auth.uid()) IS NOT NULL));
alter policy "semester_baca" on "public"."semester"
  using (((select auth.uid()) IS NOT NULL));
alter policy "setoran_ubah" on "public"."hifzh_setoran"
  using ((apakah_admin() OR (penyimak_id = (select auth.uid()))))
  with check ((apakah_admin() OR (penyimak_id = (select auth.uid()))));
alter policy "setoran_hapus" on "public"."hifzh_setoran"
  using ((apakah_admin() OR (penyimak_id = (select auth.uid()))));
alter policy "ujian_hifzh_hapus" on "public"."hifzh_ujian"
  using ((apakah_admin() OR (penguji_id = (select auth.uid()))));
alter policy "nilai_harian_ubah" on "public"."diniyyah_nilai_harian"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))))
  with check ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "nilai_harian_hapus" on "public"."diniyyah_nilai_harian"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "ujian_diniyyah_ubah" on "public"."diniyyah_ujian"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))))
  with check ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "ujian_diniyyah_hapus" on "public"."diniyyah_ujian"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "olahraga_baca" on "public"."olahraga_sesi"
  using (((select auth.uid()) IS NOT NULL));
alter policy "olahraga_ubah" on "public"."olahraga_sesi"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))))
  with check ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "catatan_tambah_staff" on "public"."catatan_musyrif"
  with check ((apakah_staff() AND (pelapor_id = (select auth.uid()))));
alter policy "catatan_ubah" on "public"."catatan_musyrif"
  using ((apakah_admin() OR (pelapor_id = (select auth.uid()))))
  with check ((apakah_admin() OR (pelapor_id = (select auth.uid()))));
alter policy "catatan_hapus" on "public"."catatan_musyrif"
  using ((apakah_admin() OR (pelapor_id = (select auth.uid()))));
alter policy "olahraga_hapus" on "public"."olahraga_sesi"
  using ((apakah_admin() OR (pengisi_id = (select auth.uid()))));
alter policy "kehadiran_tambah_peran" on "public"."kehadiran"
  with check (((pengisi_id = (select auth.uid())) AND ((apakah_admin() AND (sesi_jenis <> 'ekstrakurikuler'::sesi_jenis)) OR (punya_peran('pengajar_hifzh'::peran) AND (sesi_jenis = 'hifzh'::sesi_jenis)) OR (punya_peran('pengajar_diniyyah'::peran) AND (sesi_jenis = 'diniyyah'::sesi_jenis)) OR (punya_peran('pengajar_ekstrakurikuler'::peran) AND (sesi_jenis = 'ekstrakurikuler'::sesi_jenis)))));
alter policy "kehadiran_ekstrakurikuler_hanya_pengajar_delete" on "public"."kehadiran"
  using (((sesi_jenis <> 'ekstrakurikuler'::sesi_jenis) OR (punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid())))));
alter policy "profiles_tambah_wali_sendiri" on "public"."profiles"
  with check (((id = (select auth.uid())) AND (peran = 'wali'::peran) AND (peran_tambahan = '{}'::peran[])));
alter policy "pengajar_kelas_baca_sendiri" on "public"."pengajar_kelas"
  using ((profile_id = (select auth.uid())));
alter policy "wali_santri_baca" on "public"."wali_santri"
  using ((apakah_admin() OR (profile_id = (select auth.uid()))));
alter policy "setoran_tambah_peran" on "public"."hifzh_setoran"
  with check (((punya_peran('admin'::peran) OR punya_peran('pengajar_hifzh'::peran)) AND (penyimak_id = (select auth.uid()))));
alter policy "ujian_hifzh_tambah_peran" on "public"."hifzh_ujian"
  with check (((punya_peran('admin'::peran) OR punya_peran('pengajar_hifzh'::peran)) AND (penguji_id = (select auth.uid()))));
alter policy "nilai_harian_tambah_peran" on "public"."diniyyah_nilai_harian"
  with check (((punya_peran('admin'::peran) OR punya_peran('pengajar_diniyyah'::peran)) AND (pengisi_id = (select auth.uid()))));
alter policy "ujian_diniyyah_tambah_peran" on "public"."diniyyah_ujian"
  with check (((punya_peran('admin'::peran) OR punya_peran('pengajar_diniyyah'::peran)) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_tambah_peran" on "public"."ekstrakurikuler_nilai_harian"
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_ubah" on "public"."ekstrakurikuler_nilai_harian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))))
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_hapus" on "public"."ekstrakurikuler_nilai_harian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_hanya_pengajar_insert" on "public"."ekstrakurikuler_nilai_harian"
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_hanya_pengajar_update" on "public"."ekstrakurikuler_nilai_harian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))))
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_nilai_hanya_pengajar_delete" on "public"."ekstrakurikuler_nilai_harian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_tambah_peran" on "public"."ekstrakurikuler_ujian"
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_ubah" on "public"."ekstrakurikuler_ujian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))))
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_hapus" on "public"."ekstrakurikuler_ujian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_hanya_pengajar_insert" on "public"."ekstrakurikuler_ujian"
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_hanya_pengajar_update" on "public"."ekstrakurikuler_ujian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))))
  with check ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "ekstrakurikuler_ujian_hanya_pengajar_delete" on "public"."ekstrakurikuler_ujian"
  using ((punya_peran('pengajar_ekstrakurikuler'::peran) AND (pengisi_id = (select auth.uid()))));
alter policy "jadwal_baca" on "public"."jadwal_sesi"
  using (((select auth.uid()) IS NOT NULL));
alter policy "olahraga_tambah_pemilik" on "public"."olahraga_sesi"
  with check (((pengisi_id = (select auth.uid())) AND (apakah_admin() OR (EXISTS ( SELECT 1
   FROM pengajar_kelas pk
  WHERE ((pk.profile_id = (select auth.uid())) AND (pk.peran = ANY (ARRAY['pengajar_hifzh'::peran, 'pengajar_diniyyah'::peran, 'musyrif'::peran])) AND punya_peran(pk.peran)))))));

commit;
notify pgrst, 'reload schema';
