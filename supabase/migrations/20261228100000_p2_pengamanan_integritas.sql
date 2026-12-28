-- P2: lindungi integritas kehadiran, akses kelas, dan RPC internal WhatsApp.
-- Tidak menghapus/mengubah baris historis. Terapkan setelah frontend P2
-- aktif (pembacaan nomor WhatsApp sendiri menggunakan RPC baru).
begin;

-- Tautan kelas bukan hak akses bila perannya sudah dicabut.
create or replace function public.tertaut_kelas_santri(p_santri_id uuid, p_peran public.peran)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.punya_peran(p_peran) and exists (
    select 1 from public.pengajar_kelas pk
    join public.santri s on s.kelas_id = pk.kelas_id
    where pk.profile_id = auth.uid() and pk.peran = p_peran and s.id = p_santri_id
  );
$$;
create or replace function public.tertaut_kelas_santri_salah_satu(p_santri_id uuid, p_peran public.peran[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.pengajar_kelas pk
    join public.santri s on s.kelas_id = pk.kelas_id
    where pk.profile_id = auth.uid() and pk.peran = any(p_peran)
      and public.punya_peran(pk.peran) and s.id = p_santri_id
  );
$$;
create or replace function public.wali_dari_santri(p_santri_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.punya_peran('wali') and exists (
    select 1 from public.wali_santri ws where ws.profile_id = auth.uid() and ws.santri_id = p_santri_id
  );
$$;
revoke all on function public.tertaut_kelas_santri(uuid, public.peran),
  public.tertaut_kelas_santri_salah_satu(uuid, public.peran[]), public.wali_dari_santri(uuid)
  from public, anon;
grant execute on function public.tertaut_kelas_santri(uuid, public.peran),
  public.tertaut_kelas_santri_salah_satu(uuid, public.peran[]), public.wali_dari_santri(uuid)
  to authenticated;

drop policy if exists olahraga_tambah_pemilik on public.olahraga_sesi;
create policy olahraga_tambah_pemilik on public.olahraga_sesi for insert to authenticated
with check (
  pengisi_id = auth.uid() and (public.apakah_admin() or exists (
    select 1 from public.pengajar_kelas pk
    where pk.profile_id = auth.uid()
      and pk.peran in ('pengajar_hifzh', 'pengajar_diniyyah', 'musyrif')
      and public.punya_peran(pk.peran)
  ))
);

-- Validasi server, bukan hanya filter browser. Lock SHARE mencegah
-- kelas/slot berubah ketika catatan baru sedang diperiksa.
create or replace function private.jaga_konteks_kehadiran()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kelas uuid;
  v_aktif boolean;
  v_jadwal public.jadwal_sesi;
begin
  select s.kelas_id, s.status_aktif into v_kelas, v_aktif
  from public.santri s where s.id = new.santri_id for share;
  if not found or v_aktif is not true then
    raise exception 'Kehadiran baru hanya dapat dicatat untuk santri aktif.' using errcode = '23514';
  end if;
  -- Tanpa slot tetap sah (data lama dan sesi tanpa jadwal).
  if new.jadwal_id is null then return new; end if;
  select j.* into v_jadwal from public.jadwal_sesi j where j.id = new.jadwal_id for share;
  if not found or v_jadwal.aktif is not true then
    raise exception 'Slot tidak ditemukan atau sudah nonaktif. Muat ulang jadwal.' using errcode = '23514';
  end if;
  if v_jadwal.jenis is distinct from new.sesi_jenis then
    raise exception 'Slot jadwal tidak sesuai jenis sesi kehadiran.' using errcode = '23514';
  end if;
  if v_jadwal.kelas_id is not null and v_jadwal.kelas_id is distinct from v_kelas then
    raise exception 'Slot jadwal tidak sesuai kelas santri.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.jaga_konteks_kehadiran() from public, anon, authenticated;
drop trigger if exists kehadiran_jaga_konteks_trg on public.kehadiran;
create trigger kehadiran_jaga_konteks_trg before insert on public.kehadiran
  for each row execute function private.jaga_konteks_kehadiran();

-- Slot yang sudah dipakai tidak dihapus atau dipindah jenis/kelas.
-- Label/jam, mapel bawaan dan nonaktif tetap boleh diubah oleh admin.
create or replace function private.jaga_jadwal_terpakai()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.jenis is not distinct from old.jenis and new.kelas_id is not distinct from old.kelas_id then
      return new;
    end if;
  end if;
  if exists (select 1 from public.kehadiran k where k.jadwal_id = old.id) then
    raise exception 'Slot sudah memiliki riwayat kehadiran. Nonaktifkan slot lama dan buat slot baru bila perlu.' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function private.jaga_jadwal_terpakai() from public, anon, authenticated;
-- Indeks membuat pemeriksaan riwayat slot tidak perlu scan seluruh tabel.
create index if not exists idx_kehadiran_jadwal on public.kehadiran(jadwal_id);
drop trigger if exists jadwal_jaga_terpakai_trg on public.jadwal_sesi;
create trigger jadwal_jaga_terpakai_trg before update of jenis, kelas_id or delete on public.jadwal_sesi
  for each row execute function private.jaga_jadwal_terpakai();

-- Frontend P1 hanya INSERT ... ON CONFLICT DO NOTHING; tidak memerlukan
-- UPDATE/DELETE. Revisi status tetap melalui RPC admin security definer.
-- Jangan beri jalur langsung untuk mengubah mapel/status atau menghapus log.
revoke update, delete on public.kehadiran from public, anon, authenticated;

-- Pembantu SECURITY DEFINER WhatsApp murni internal. Tanpa REVOKE
-- klien dapat memanggil RPC pengirim/pembaca identitas di luar RLS.
revoke execute on function public.wa_aktif(),
  public.wa_nama_profil(uuid), public.wa_nama_santri(uuid),
  public.wa_identitas_santri(uuid),
  public.wa_bungkus_contoh(uuid, text, text, text),
  public.wa_bungkus_contoh(uuid, text, text, text, text),
  public.wa_kirim_santri(uuid, text, uuid, text, text),
  public.wa_kirim_santri_mentah(uuid, text, uuid, text)
  from public, anon, authenticated;
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'antrekan\_whatsapp\_%' escape '\'
      and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.signature);
  end loop;
end $$;

-- Hanya RPC rekap yang diizinkan bagi admin (dan worker service_role).
create or replace function public.hitung_penerima_rekap_whatsapp(p_santri_id uuid default null)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare v_jumlah integer;
begin
  if not public.apakah_admin() and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Hanya admin yang dapat menghitung penerima rekap WhatsApp.' using errcode = '42501';
  end if;
  select count(*)::int into v_jumlah
  from public.wali_santri ws join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  join public.santri s on s.id = ws.santri_id
  where (p_santri_id is null and s.status_aktif) or ws.santri_id = p_santri_id;
  return v_jumlah;
end $$;
revoke all on function public.hitung_penerima_rekap_whatsapp(uuid) from public, anon;
grant execute on function public.hitung_penerima_rekap_whatsapp(uuid) to authenticated, service_role;

-- Nomor pribadi tidak boleh ikut terbaca oleh staf yang memerlukan
-- nama profil untuk label pengisi. Admin tetap kelola wali_whatsapp.
revoke select on public.profiles from public, anon, authenticated;
revoke select (nomor_whatsapp) on public.profiles from public, anon, authenticated;
grant select (id, nama, peran, peran_tambahan, created_at, updated_at) on public.profiles to authenticated;
create or replace function public.nomor_whatsapp_saya()
returns text language sql stable security definer set search_path = '' as $$
  select nomor_whatsapp from public.profiles where id = auth.uid();
$$;
revoke all on function public.nomor_whatsapp_saya() from public, anon;
grant execute on function public.nomor_whatsapp_saya() to authenticated;

-- Akses tabel WhatsApp sesuai fitur yang memang digunakan klien.
-- Queue hanya dibaca admin; INSERT melalui pemicu, pengiriman oleh worker.
revoke all on public.wali_whatsapp, public.pengaturan_whatsapp, public.antrean_whatsapp from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.antrean_whatsapp from authenticated;
grant select on public.antrean_whatsapp to authenticated;
grant select, insert, update, delete on public.wali_whatsapp to authenticated;
grant select, insert, update on public.pengaturan_whatsapp to authenticated;
grant all on public.wali_whatsapp, public.pengaturan_whatsapp, public.antrean_whatsapp to service_role;

-- Pertahankan isi rekap yang ada, perketat otorisasi pemanggil.
create or replace function public.kirim_rekap_whatsapp(
  p_mulai date, p_selesai date, p_santri_id uuid default null)
returns integer language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_jumlah integer := 0;
  v_rincian text;
  v_baris text;
begin
  if not public.apakah_admin() and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Hanya admin yang dapat mengirim rekap WhatsApp.' using errcode = '42501';
  end if;
  if p_selesai < p_mulai then
    raise exception 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  end if;
  if not public.wa_aktif() then
    raise exception 'Saklar laporan WhatsApp sedang mati. Nyalakan dulu di Panel Admin.';
  end if;

  for r in
    select s.id as santri_id, s.nama, ws.profile_id, ww.nomor, pr.nama as nama_wali
    from public.wali_santri ws
    join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
    join public.santri s on s.id = ws.santri_id
    join public.profiles pr on pr.id = ws.profile_id
    where (p_santri_id is null and s.status_aktif)
       or ws.santri_id = p_santri_id
  loop
    v_rincian :=
      '*Periode:* ' || public.tanggal_indonesia(p_mulai) ||
      ' s.d. ' || public.tanggal_indonesia(p_selesai);

    -- Setoran hifzh
    select '*Setoran Hafalan:* ' || count(*) || ' kali' ||
      case when count(*) > 0 then
        ' (lancar ' || count(*) filter (where nilai_huruf = 'L') ||
        ', ulang ' || count(*) filter (where nilai_huruf = 'U') || ')'
      else '' end
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;
    select '*Setoran Terakhir:* ' || surat || ' ayat ' || ayat_dari || '-' ||
      ayat_sampai || ' (' || public.tanggal_indonesia(tanggal_masehi) || ')'
    into v_baris
    from public.hifzh_setoran
    where santri_id = r.santri_id and tanggal_masehi between p_mulai and p_selesai
    order by tanggal_masehi desc, created_at desc limit 1;
    if v_baris is not null then
      v_rincian := v_rincian || chr(10) || v_baris;
    end if;

    -- Kehadiran per status
    select '✅ Kehadiran: hadir ' || count(*) filter (where status::text = 'hadir') ||
      ', telat ' || count(*) filter (where status::text = 'telat') ||
      ', sakit ' || count(*) filter (where status::text = 'sakit') ||
      ', izin ' || count(*) filter (where status::text = 'izin') ||
      ', alpa ' || count(*) filter (where status::text = 'alpa')
    into v_baris
    from public.kehadiran
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Penilaian pelajaran
    select '*Penilaian Pelajaran:* ' || count(*) || ' nilai' ||
      case when count(*) > 0 then
        ', rata-rata ' || trim(to_char(avg(nilai), 'FM999990.99'))
      else '' end
    into v_baris
    from public.diniyyah_nilai_harian
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Perizinan
    select '*Perizinan:* ' || count(*) || ' pengajuan' ||
      case when count(*) > 0 then
        ' (disetujui ' || count(*) filter (where status in ('disetujui','sedang_izin','sudah_kembali')) ||
        ', menunggu ' || count(*) filter (where status = 'menunggu') || ')'
      else '' end
    into v_baris
    from public.perizinan_santri
    where santri_id = r.santri_id
      and (rencana_keluar at time zone 'Asia/Jakarta')::date between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Kesehatan & catatan musyrif
    select '*Kesehatan:* ' || count(*) || ' catatan' ||
      case when count(*) > 0 then
        ' (pulih ' || count(*) filter (where status = 'pulih') || ')'
      else '' end
    into v_baris
    from public.kesehatan_santri
    where santri_id = r.santri_id and dihapus_pada is null
      and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    select '*Catatan Musyrif:* ' || count(*) || ' catatan'
    into v_baris
    from public.catatan_musyrif
    where santri_id = r.santri_id and tanggal between p_mulai and p_selesai;
    v_rincian := v_rincian || chr(10) || v_baris;

    -- Tagihan SPP periode berjalan (semua tagihan aktif s.d. selesai)
    select '*Tagihan:* ' ||
      case when count(*) = 0 then 'tidak ada tagihan aktif'
      else count(*) || ' tagihan, sisa belum terbayar ' ||
        public.wa_rupiah(coalesce(sum(sisa), 0)) ||
        case when coalesce(sum(sisa), 0) = 0 then ' (lunas)' else '' end
      end
    into v_baris
    from (
      select t.id, greatest(t.nominal - coalesce((
        select sum(p.nominal) from public.pembayaran_santri p
        where p.tagihan_id = t.id and p.status = 'diterima'), 0), 0) as sisa
      from public.tagihan_santri t
      where t.santri_id = r.santri_id and t.status = 'aktif'
        and t.periode <= p_selesai
    ) x;
    v_rincian := v_rincian || chr(10) || v_baris;

    insert into public.antrean_whatsapp
      (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
    values (r.profile_id, r.santri_id, 'rekap', gen_random_uuid(), r.nomor,
      public.wa_bungkus_contoh(r.santri_id,
        'laporan rekap keseluruhan ananda periode ' ||
          public.tanggal_indonesia(p_mulai) || ' s.d. ' ||
          public.tanggal_indonesia(p_selesai), v_rincian, r.nama_wali,
        'LAPORAN REKAP KESELURUHAN'));
    v_jumlah := v_jumlah + 1;
  end loop;

  return v_jumlah;
end;
$$;
revoke all on function public.kirim_rekap_whatsapp(date,date,uuid) from public, anon;
grant execute on function public.kirim_rekap_whatsapp(date,date,uuid) to authenticated, service_role;

commit;
notify pgrst, 'reload schema';
