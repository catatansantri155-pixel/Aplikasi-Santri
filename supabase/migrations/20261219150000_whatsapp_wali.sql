-- =====================================================================
-- 20261219150000_whatsapp_wali.sql — Laporan WhatsApp ke wali (GOWA)
--
-- Rancangan keamanan: aplikasi TIDAK memanggil gateway WhatsApp.
-- Pemicu database menulis antrean pesan ke public.antrean_whatsapp;
-- worker kecil di server pondok menarik antrean, mengirim lewat
-- gateway lokal (GOWA), lalu memperbarui status. Gateway tidak pernah
-- diekspos ke internet.
--
-- Isi:
-- 1) public.wali_whatsapp      — nomor WhatsApp per akun wali.
-- 2) public.pengaturan_whatsapp — saklar global (awal: MATI).
-- 3) public.antrean_whatsapp   — antrean pesan keluar.
-- 4) Pemicu pada hifzh_setoran & kehadiran: bila saklar nyala dan
--    wali santri punya nomor, buat satu pesan antrean per wali.
--    Unik (jenis, sumber_id, wali) mencegah duplikat kejadian sama.
-- RLS: ketiganya khusus admin. Worker memakai service_role.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Nomor WhatsApp wali (terpisah dari profiles agar tidak ikut
--    terbaca kebijakan baca profiles oleh staf lain).
-- ---------------------------------------------------------------------
create table if not exists public.wali_whatsapp (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  nomor      text not null check (nomor ~ '^62[0-9]{8,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.wali_whatsapp is
  'Nomor WhatsApp akun wali dalam format internasional tanpa plus (62...). Khusus admin (RLS).';

drop trigger if exists wali_whatsapp_set_updated_at on public.wali_whatsapp;
create trigger wali_whatsapp_set_updated_at
  before update on public.wali_whatsapp
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2) Saklar global kirim WhatsApp (satu baris, awal MATI).
-- ---------------------------------------------------------------------
create table if not exists public.pengaturan_whatsapp (
  id         boolean primary key default true check (id),
  aktif      boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
comment on table public.pengaturan_whatsapp is
  'Saklar global laporan WhatsApp ke wali. Satu baris; aktif=false berarti tidak ada antrean baru dibuat.';

insert into public.pengaturan_whatsapp (id, aktif)
values (true, false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3) Antrean pesan keluar.
-- ---------------------------------------------------------------------
create table if not exists public.antrean_whatsapp (
  id              uuid primary key default gen_random_uuid(),
  wali_profile_id uuid references public.profiles (id) on delete set null,
  santri_id       uuid references public.santri (id) on delete set null,
  jenis           text not null check (jenis in ('setoran', 'kehadiran', 'uji')),
  sumber_id       uuid,
  nomor_tujuan    text not null check (nomor_tujuan ~ '^62[0-9]{8,14}$'),
  isi             text not null check (char_length(trim(isi)) > 0),
  status          text not null default 'antre'
                  check (status in ('antre', 'terkirim', 'gagal')),
  percobaan       integer not null default 0 check (percobaan >= 0),
  error_terakhir  text,
  dibuat_pada     timestamptz not null default now(),
  terkirim_pada   timestamptz,
  unique (jenis, sumber_id, wali_profile_id)
);
comment on table public.antrean_whatsapp is
  'Antrean laporan WhatsApp ke wali. Ditulis pemicu database, dikirim worker server pondok lewat GOWA lokal. Khusus admin (RLS); worker memakai service_role.';

create index if not exists antrean_whatsapp_status_idx
  on public.antrean_whatsapp (status, dibuat_pada);

-- ---------------------------------------------------------------------
-- RLS: khusus admin untuk ketiganya.
-- ---------------------------------------------------------------------
alter table public.wali_whatsapp       enable row level security;
alter table public.pengaturan_whatsapp enable row level security;
alter table public.antrean_whatsapp    enable row level security;

drop policy if exists wali_whatsapp_admin on public.wali_whatsapp;
create policy wali_whatsapp_admin on public.wali_whatsapp
  for all to authenticated
  using (public.apakah_admin())
  with check (public.apakah_admin());

drop policy if exists pengaturan_whatsapp_admin on public.pengaturan_whatsapp;
create policy pengaturan_whatsapp_admin on public.pengaturan_whatsapp
  for all to authenticated
  using (public.apakah_admin())
  with check (public.apakah_admin());

drop policy if exists antrean_whatsapp_admin on public.antrean_whatsapp;
create policy antrean_whatsapp_admin on public.antrean_whatsapp
  for all to authenticated
  using (public.apakah_admin())
  with check (public.apakah_admin());

-- ---------------------------------------------------------------------
-- Pembantu: tanggal Indonesia "19 Desember 2026".
-- ---------------------------------------------------------------------
create or replace function public.tanggal_indonesia(p_tanggal date)
returns text
language sql
immutable
as $$
  select extract(day from p_tanggal)::int::text || ' ' ||
    (array['Januari','Februari','Maret','April','Mei','Juni','Juli',
           'Agustus','September','Oktober','November','Desember'])
      [extract(month from p_tanggal)::int] || ' ' ||
    extract(year from p_tanggal)::int::text;
$$;

-- ---------------------------------------------------------------------
-- Pemicu setoran hifzh -> antrean per wali bernomor.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_setoran()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nama_santri text;
  v_jenis_label text;
  v_isi text;
begin
  if not coalesce((select aktif from public.pengaturan_whatsapp where id), false) then
    return new;
  end if;

  select nama into v_nama_santri from public.santri where id = new.santri_id;
  v_jenis_label := case new.jenis
    when 'BC' then 'membaca sebelum menghafal'
    when 'BR' then 'menambah hafalan baru'
    when 'TS' then 'tes hafalan baru'
    when 'LM' then 'mengulang hafalan lama'
    else new.jenis::text
  end;

  v_isi :=
    'Assalamualaikum warahmatullahi wabarakatuh.' || chr(10) || chr(10) ||
    'Laporan setoran hafalan ananda ' || coalesce(v_nama_santri, 'santri') ||
    ' pada ' || public.tanggal_indonesia(new.tanggal_masehi) || ':' || chr(10) ||
    'Jenis: ' || v_jenis_label || chr(10) ||
    'Surat: ' || new.surat || ' ayat ' || new.ayat_dari || '-' || new.ayat_sampai ||
    ' (halaman ' || new.halaman || ')' ||
    case when new.nilai_huruf is not null
      then chr(10) || 'Nilai: ' ||
        case new.nilai_huruf when 'L' then 'Lancar' when 'U' then 'Ulang' else new.nilai_huruf end
      else '' end ||
    case when coalesce(trim(new.tugas_berikutnya), '') <> ''
      then chr(10) || 'Tugas berikutnya: ' || trim(new.tugas_berikutnya)
      else '' end ||
    chr(10) || chr(10) ||
    'Jazakumullah khairan atas doa dan dukungannya. ' ||
    'Pesan otomatis dari Aplikasi Monitoring Santri Minhajus Sunnah Magelang.';

  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select ws.profile_id, new.santri_id, 'setoran', new.id, ww.nomor, v_isi
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  where ws.santri_id = new.santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;

  return new;
end;
$$;

drop trigger if exists hifzh_setoran_antre_whatsapp on public.hifzh_setoran;
create trigger hifzh_setoran_antre_whatsapp
  after insert on public.hifzh_setoran
  for each row execute function public.antrekan_whatsapp_setoran();

-- ---------------------------------------------------------------------
-- Pemicu kehadiran -> antrean per wali bernomor.
-- ---------------------------------------------------------------------
create or replace function public.antrekan_whatsapp_kehadiran()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nama_santri text;
  v_sesi_label text;
  v_status_label text;
  v_isi text;
begin
  if not coalesce((select aktif from public.pengaturan_whatsapp where id), false) then
    return new;
  end if;

  select nama into v_nama_santri from public.santri where id = new.santri_id;
  v_sesi_label := case new.sesi_jenis
    when 'hifzh' then 'hifzh'
    when 'diniyyah' then 'diniyyah'
    when 'olahraga' then 'olahraga'
    else new.sesi_jenis::text
  end;
  v_status_label := case new.status::text
    when 'hadir' then 'hadir'
    when 'telat' then 'hadir terlambat'
    when 'sakit' then 'sakit'
    when 'izin' then 'izin'
    when 'alpa' then 'alpa (tanpa keterangan)'
    else new.status::text
  end;

  v_isi :=
    'Assalamualaikum warahmatullahi wabarakatuh.' || chr(10) || chr(10) ||
    'Laporan kehadiran ananda ' || coalesce(v_nama_santri, 'santri') ||
    ' pada ' || public.tanggal_indonesia(new.tanggal) || ': ' ||
    v_status_label || ' pada sesi ' || v_sesi_label || '.' || chr(10) || chr(10) ||
    'Jazakumullah khairan atas doa dan dukungannya. ' ||
    'Pesan otomatis dari Aplikasi Monitoring Santri Minhajus Sunnah Magelang.';

  insert into public.antrean_whatsapp
    (wali_profile_id, santri_id, jenis, sumber_id, nomor_tujuan, isi)
  select ws.profile_id, new.santri_id, 'kehadiran', new.id, ww.nomor, v_isi
  from public.wali_santri ws
  join public.wali_whatsapp ww on ww.profile_id = ws.profile_id
  where ws.santri_id = new.santri_id
  on conflict (jenis, sumber_id, wali_profile_id) do nothing;

  return new;
end;
$$;

drop trigger if exists kehadiran_antre_whatsapp on public.kehadiran;
create trigger kehadiran_antre_whatsapp
  after insert on public.kehadiran
  for each row execute function public.antrekan_whatsapp_kehadiran();

commit;

notify pgrst, 'reload schema';
