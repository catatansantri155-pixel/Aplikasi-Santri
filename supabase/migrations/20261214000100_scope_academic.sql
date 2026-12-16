-- Restrictive policies intersect existing ownership and guardian rules.
create policy hifzh_setoran_scope on public.hifzh_setoran as restrictive
  for select to authenticated using (public.peran_saya() <> 'pengajar_diniyyah');
alter policy hifzh_setoran_peran_insert on public.hifzh_setoran
  with check (public.peran_saya() = 'pengajar_hifzh');

create policy hifzh_ujian_scope on public.hifzh_ujian as restrictive
  for select to authenticated using (public.peran_saya() <> 'pengajar_diniyyah');
alter policy hifzh_ujian_peran_insert on public.hifzh_ujian
  with check (public.peran_saya() = 'pengajar_hifzh');

create policy diniyyah_nilai_harian_scope on public.diniyyah_nilai_harian as restrictive
  for select to authenticated using (public.peran_saya() <> 'pengajar_hifzh');
alter policy diniyyah_nilai_harian_peran_insert on public.diniyyah_nilai_harian
  with check (public.peran_saya() = 'pengajar_diniyyah');

create policy diniyyah_ujian_scope on public.diniyyah_ujian as restrictive
  for select to authenticated using (public.peran_saya() <> 'pengajar_hifzh');
alter policy diniyyah_ujian_peran_insert on public.diniyyah_ujian
  with check (public.peran_saya() = 'pengajar_diniyyah');

create policy kehadiran_scope on public.kehadiran as restrictive
  for select to authenticated using (public.peran_saya() in ('admin','wali','musyrif') or (public.peran_saya() = 'pengajar_hifzh' and sesi_jenis = 'hifzh') or (public.peran_saya() = 'pengajar_diniyyah' and sesi_jenis = 'diniyyah'));
alter policy kehadiran_peran_insert on public.kehadiran
  with check ((public.peran_saya() = 'pengajar_hifzh' and sesi_jenis = 'hifzh') or (public.peran_saya() = 'pengajar_diniyyah' and sesi_jenis = 'diniyyah'));

notify pgrst, 'reload schema';
