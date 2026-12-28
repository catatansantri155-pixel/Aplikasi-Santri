-- =====================================================================
-- Audit area D 27 Des 2026 (musyrif/perizinan/kesehatan/olahraga).
-- Temuan simulasi lokal PGlite 30/30/30/30 (lihat laporan audit):
-- 1) petugas_izin/petugas_kesehatan/admin_pondok hanya mengakui peran
--    UTAMA: musyrif/admin sebagai peran tambahan (rangkap, mis. Idris
--    hifzh+diniyyah+musyrif) melihat daftar perizinan/kesehatan kelas
--    tautannya tetapi aksi/simpan/arsip ditolak. Samakan dengan
--    punya_peran_pengguna (utama maupun tambahan), pola 20261220130000.
-- 2) simpan_kesehatan jalur UBAH tidak memeriksa kelas tautan musyrif
--    (pemicu jaga_kelas_musyrif hanya jalan saat insert/update
--    santri_id, sedangkan RPC ubah tidak menyentuh santri_id):
--    musyrif kelas lain bisa mengubah catatan kesehatan santri mana
--    pun bila tahu id+revisi. Tambahkan cek yang sama seperti insert.
-- 3) Notifikasi perizinan dikirim ke SEMUA musyrif walau tidak tertaut
--    kelas santri itu; barisnya tidak terbaca RLS (boleh_lihat_izin)
--    dan menumpuk. Batasi penerima musyrif ke yang tertaut kelasnya.
-- 4) Catatan musyrif bertanggal masa depan diterima (kesehatan sudah
--    menolak). Tolak tanggal > hari ini WIB pada insert/update.
-- 5) Kehadiran olahraga untuk sesi bertanggal masa depan diterima dan
--    langsung mengantre WhatsApp. Sesi masa depan tetap boleh dibuat
--    (perencanaan), kehadirannya yang ditolak sampai harinya.
-- 6) Buat sesi olahraga oleh ekstra/musyrif tanpa tautan (di bawah).
-- Idempoten sebisa mungkin; TIDAK mengubah data yang sudah ada.
-- =====================================================================

begin;

-- 1) Petugas berbasis peran utama maupun tambahan.
create or replace function private.petugas_izin()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    private.punya_peran_pengguna(auth.uid(), 'admin')
    or private.punya_peran_pengguna(auth.uid(), 'musyrif'));
$$;

create or replace function private.petugas_kesehatan()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    private.punya_peran_pengguna(auth.uid(), 'admin')
    or private.punya_peran_pengguna(auth.uid(), 'musyrif'));
$$;

create or replace function private.admin_pondok()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and private.punya_peran_pengguna(auth.uid(), 'admin');
$$;

-- 2) simpan_kesehatan: cek kelas tautan juga pada jalur ubah.
--    Badan fungsi sama dengan 20261107014028 kecuali blok cek kelas.
create or replace function private.simpan_kesehatan(p_data jsonb,p_id uuid,p_revisi integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare k public.kesehatan_santri;v_key uuid=(p_data->>'kunci')::uuid;v_anak uuid=(p_data->>'santri_id')::uuid;v_tanggal date=(p_data->>'tanggal')::date;v_nama text;begin
 if not private.petugas_kesehatan()then raise exception 'Catatan kesehatan hanya diisi admin atau musyrif'using errcode='42501';end if;
 if v_anak is null or v_tanggal is null or v_tanggal<'1900-01-01'::date or v_tanggal>(now()at time zone 'Asia/Jakarta')::date then raise exception 'Tanggal kesehatan tidak boleh di masa depan'using errcode='22023';end if;
 -- Musyrif hanya santri kelas tautannya (admin bebas; wali tertaut
 -- mengikuti perilaku insert lama lewat pemicu jaga_kelas_musyrif).
 if not public.apakah_admin()
    and not public.wali_dari_santri(v_anak)
    and not public.tertaut_kelas_santri(v_anak, 'musyrif') then
   raise exception 'Santri ini bukan kelas tautan Anda. Minta admin menautkan Anda ke kelasnya di Penautan Pengajar-Kelas.'
     using errcode='42501';
 end if;
 select nama into v_nama from public.profiles where id=auth.uid();
 if p_id is null then
  select * into k from public.kesehatan_santri where kunci=v_key for update;
  if found then
   if k.pembuat_id is distinct from auth.uid()or row(k.santri_id,k.tanggal,k.keluhan,k.tindakan,k.rujukan,k.status)is distinct from row(v_anak,v_tanggal,btrim(p_data->>'keluhan'),btrim(coalesce(p_data->>'tindakan','')),btrim(coalesce(p_data->>'rujukan','')),p_data->>'status')then raise exception 'Catatan sudah tersimpan dengan data berbeda. Muat ulang.'using errcode='22023';end if;return k.id;
  end if;
  if not exists(select 1 from public.santri s where s.id=v_anak and s.status_aktif)then raise exception 'Pilih santri aktif'using errcode='22023';end if;
  insert into public.kesehatan_santri(kunci,santri_id,tanggal,keluhan,tindakan,rujukan,status,pembuat_id,petugas_nama)values(v_key,v_anak,v_tanggal,btrim(p_data->>'keluhan'),btrim(coalesce(p_data->>'tindakan','')),btrim(coalesce(p_data->>'rujukan','')),p_data->>'status',auth.uid(),v_nama)returning id into p_id;
 else
  select * into k from public.kesehatan_santri where id=p_id for update;
  if not found or k.dihapus_pada is not null or k.santri_id<>v_anak then raise exception 'Catatan tidak tersedia atau santri berubah'using errcode='22023';end if;
  if p_revisi is null or k.revisi<>p_revisi then raise exception 'Catatan berubah. Muat ulang.'using errcode='40001';end if;
  update public.kesehatan_santri set tanggal=v_tanggal,keluhan=btrim(p_data->>'keluhan'),tindakan=btrim(coalesce(p_data->>'tindakan','')),rujukan=btrim(coalesce(p_data->>'rujukan','')),status=p_data->>'status',petugas_nama=v_nama,revisi=revisi+1,updated_at=now()where id=p_id;
 end if;return p_id;end $$;

-- 3) Notifikasi perizinan: musyrif penerima hanya yang tertaut kelas
--    santri itu (admin semua; wali tertaut seperti sebelumnya).
create or replace function private.kirim_notifikasi_izin()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_nama text; label text; begin
  select s.nama into v_nama from public.santri s where s.id = new.santri_id;
  label = case new.status
    when 'menunggu' then 'Pengajuan izin menunggu pemeriksaan'
    when 'perlu_perbaikan' then 'Pengajuan izin perlu diperbaiki'
    when 'disetujui' then 'Izin disetujui'
    when 'ditolak' then 'Izin ditolak'
    when 'dibatalkan' then 'Izin dibatalkan'
    when 'sedang_izin' then 'Keberangkatan santri dicatat'
    when 'sudah_kembali' then 'Santri sudah kembali' end;
  insert into public.notifikasi_perizinan (izin_id, pengguna_id, revisi, judul)
  select new.id, p.id, new.revisi, label || ' · ' || v_nama
  from public.profiles p
  where p.id <> auth.uid()
    and (private.punya_peran_pengguna(p.id, 'admin')
         or (private.punya_peran_pengguna(p.id, 'musyrif')
             and exists (
               select 1 from public.pengajar_kelas pk
               join public.santri s on s.kelas_id = pk.kelas_id
               where pk.profile_id = p.id and pk.peran = 'musyrif'
                 and s.id = new.santri_id))
         or (new.status <> 'menunggu'
             and private.punya_peran_pengguna(p.id, 'wali')
             and exists (
               select 1 from public.wali_santri w
               where w.profile_id = p.id and w.santri_id = new.santri_id)))
  on conflict (izin_id, pengguna_id, revisi) do nothing;
  return new;
end $$;
revoke all on function private.kirim_notifikasi_izin() from public, anon, authenticated;

-- 4) Catatan musyrif tidak boleh bertanggal masa depan (WIB).
create or replace function public.jaga_tanggal_catatan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tanggal > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal catatan tidak boleh di masa depan.'
      using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.jaga_tanggal_catatan() from public, anon, authenticated;
drop trigger if exists catatan_jaga_tanggal_trg on public.catatan_musyrif;
create trigger catatan_jaga_tanggal_trg
  before insert or update of tanggal on public.catatan_musyrif
  for each row execute function public.jaga_tanggal_catatan();

-- 5) Kehadiran olahraga tidak boleh mendahului tanggal sesinya.
create or replace function public.jaga_tanggal_kehadiran_olahraga()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tanggal date;
begin
  select tanggal into v_tanggal from public.olahraga_sesi
   where id = new.olahraga_sesi_id;
  if v_tanggal is not null
     and v_tanggal > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Sesi olahraga ini belum berlangsung; kehadiran belum dapat diisi.'
      using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.jaga_tanggal_kehadiran_olahraga()
  from public, anon, authenticated;
drop trigger if exists olahraga_hadir_jaga_tanggal_trg on public.olahraga_kehadiran;
create trigger olahraga_hadir_jaga_tanggal_trg
  before insert or update on public.olahraga_kehadiran
  for each row execute function public.jaga_tanggal_kehadiran_olahraga();

commit;

notify pgrst, 'reload schema';

-- 6) Buat sesi olahraga: policy lama apakah_staff() mengizinkan
--    pengajar ekstrakurikuler dan musyrif TANPA tautan kelas membuat
--    sesi (satu sesi per tanggal untuk seluruh pondok, jadi bisa
--    mengunci tanggal). Selaraskan dengan PETA_INPUT_MODUL olahraga
--    (hifzh/diniyyah/musyrif; admin tetap untuk koreksi) dan wajib
--    punya tautan kelas untuk peran itu (admin bebas).
begin;
drop policy if exists olahraga_tambah_staff on public.olahraga_sesi;
create policy olahraga_tambah_pemilik on public.olahraga_sesi
  for insert to authenticated
  with check (
    pengisi_id = auth.uid()
    and (
      public.apakah_admin()
      or exists (
        select 1 from public.pengajar_kelas pk
        where pk.profile_id = auth.uid()
          and pk.peran in ('pengajar_hifzh', 'pengajar_diniyyah', 'musyrif')
      )
    )
  );
commit;
