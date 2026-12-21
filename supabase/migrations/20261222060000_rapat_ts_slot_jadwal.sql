-- =====================================================================
-- 20261222060000_rapat_ts_slot_jadwal.sql
-- Paket usulan rapat 22 Des 2026 (BELUM diterapkan; menunggu
-- persetujuan screenshot user):
--   1) Jenis setoran TS dipecah: TS1 (1/2 surat pertama), TS2 (1/2
--      surat kedua), TS3 (satu surat full), TST (satu surat full ke
--      penguji terakhir). Kode lama TS TIDAK dihapus agar data lama
--      tetap terbaca. Aturan nilai sama dengan TS lama: Lancar hanya
--      bila RG/KK/KB semuanya 0 (fungsi nilai_setoran diperbarui;
--      pemicu pengisi nilai_huruf yang sudah ada tetap memakainya).
--   2) Label jenis pada laporan WhatsApp setoran mengikuti pecahan TS.
--   3) Slot jam pelajaran custom: kolom aktif pada jadwal_sesi
--      (nonaktif = hilang dari pilihan kehadiran), nilai bawaan hari
--      (slot berlaku tiap hari; kehadiran dicatat per slot/pelajaran
--      lewat jadwal_id yang sudah ada), dan policy kelola slot khusus
--      admin dipastikan ada. RLS penautan pengajar-kelas TIDAK diubah.
--
-- Idempoten: aman dijalankan ulang. SENGAJA tanpa begin/commit:
-- ALTER TYPE ... ADD VALUE tidak boleh dipakai dalam transaksi yang
-- sama dengan nilai barunya; perbandingan jenis di bawah memakai
-- ::text agar tidak bergantung pada nilai enum baru.
-- =====================================================================

-- 1) Nilai enum jenis setoran baru -----------------------------------
alter type public.jenis_setoran add value if not exists 'TS1';
alter type public.jenis_setoran add value if not exists 'TS2';
alter type public.jenis_setoran add value if not exists 'TS3';
alter type public.jenis_setoran add value if not exists 'TST';

comment on type public.jenis_setoran is
  'Jenis setoran Buku Hafalan: BC membaca, BR hafalan baru, TS tes hafalan baru (kode lama), TS1 tes 1/2 surat pertama, TS2 tes 1/2 surat kedua, TS3 tes satu surat full, TST tes satu surat full ke penguji terakhir, LM hafalan lama.';

-- 2) Aturan nilai: keluarga TS sama ketatnya dengan BR ---------------
create or replace function public.nilai_setoran(
  p_jenis public.jenis_setoran, p_rg integer, p_kk integer, p_kb integer
)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_jenis::text in ('BR', 'TS', 'TS1', 'TS2', 'TS3', 'TST') then
      case when coalesce(p_rg, 0) = 0 and coalesce(p_kk, 0) = 0 and coalesce(p_kb, 0) = 0
           then 'L' else 'U' end
    else -- LM dan BC (BC sementara mengikuti LM, menunggu konfirmasi user)
      case when public.kb_konversi(p_rg, p_kk, p_kb) <= 3
           then 'L' else 'U' end
  end;
$$;
comment on function public.nilai_setoran(public.jenis_setoran, integer, integer, integer) is
  'Nilai setoran Buku Hafalan: BR/TS/TS1/TS2/TS3/TST L hanya bila semua kesalahan 0; LM/BC L bila KB konversi <= 3; selain itu U.';

-- 3) Label WhatsApp setoran mengikuti pecahan TS ---------------------
--    (isi fungsi sama dengan 20261219190000, hanya label jenis
--    ditambah TS1/TS2/TS3/TST dan perbandingan memakai ::text)
create or replace function public.antrekan_whatsapp_setoran()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_jenis_label text; v_rincian text;
begin
  v_jenis_label := case new.jenis::text
    when 'BC' then 'Membaca sebelum menghafal'
    when 'BR' then 'Menambah hafalan baru'
    when 'TS' then 'Tes hafalan baru'
    when 'TS1' then 'Tes hafalan baru, 1/2 surat pertama'
    when 'TS2' then 'Tes hafalan baru, 1/2 surat kedua'
    when 'TS3' then 'Tes hafalan baru, satu surat full'
    when 'TST' then 'Tes hafalan baru, satu surat full ke penguji terakhir'
    when 'LM' then 'Mengulang hafalan lama'
    else new.jenis::text end;
  v_rincian :=
    '*Jenis Setoran:* ' || v_jenis_label || chr(10) ||
    '*Surat:* ' || new.surat || ' ayat ' || new.ayat_dari || '-' || new.ayat_sampai ||
    ' (halaman ' || new.halaman || ')' ||
    case when new.nilai_huruf is not null
      then chr(10) || '✅ *Nilai:* *' ||
        case new.nilai_huruf when 'L' then 'Lancar' when 'U' then 'Ulang' else new.nilai_huruf end || '*'
      else '' end ||
    case when coalesce(trim(new.tugas_berikutnya), '') <> ''
      then chr(10) || '*Tugas Berikutnya:* ' || trim(new.tugas_berikutnya)
      else '' end ||
    chr(10) || '_Penyimak: ' || public.wa_nama_profil(new.penyimak_id) || '_' ||
    chr(10) || '_Dicatat: ' || public.wa_hari_tanggal_waktu(new.created_at) || '_';
  perform public.wa_kirim_santri(new.santri_id, 'setoran', new.id,
    'setoran hafalan ananda pada tanggal ' ||
      public.wa_tanggal_lengkap(new.tanggal_masehi), v_rincian);
  return new;
end;
$$;

-- 4) Slot jadwal custom: kolom aktif + hari berlaku tiap hari --------
alter table public.jadwal_sesi
  add column if not exists aktif boolean not null default true;

alter table public.jadwal_sesi
  alter column hari set default 1;

comment on table public.jadwal_sesi is
  'Slot jadwal custom per sesi (hifzh/diniyyah/ekstrakurikuler): jam_label teks bebas mis. "07.00-08.00" atau "Ba''da Subuh", mapel/pelajaran slot ini (boleh kosong), aktif=false menyembunyikan slot dari pilihan kehadiran tanpa menghapus kehadiran lama. hari konvensi ISO 1=Senin..7=Ahad; slot kelola admin berlaku tiap hari (hari=1) karena kehadiran dicatat per slot lewat jadwal_id, bukan per hari. Kelola slot khusus admin (jadwal_tulis_admin).';

-- 5) Policy kelola slot khusus admin dipastikan ada (idempoten) ------
alter table public.jadwal_sesi enable row level security;

drop policy if exists jadwal_baca on public.jadwal_sesi;
create policy jadwal_baca on public.jadwal_sesi
  for select to authenticated
  using (auth.uid() is not null);

drop policy if exists jadwal_tulis_admin on public.jadwal_sesi;
create policy jadwal_tulis_admin on public.jadwal_sesi
  for all to authenticated
  using (public.apakah_admin())
  with check (public.apakah_admin());
