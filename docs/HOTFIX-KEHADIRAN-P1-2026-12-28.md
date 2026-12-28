# P1 — Hotfix integritas Kehadiran (28 Desember 2026)

Basis: main `60b7d063df92f5b9b0e5fb1903ea59c564df1585`.
Cakupan: perbaikan P0/P1 pencatatan kehadiran dari audit kesiapan produksi,
bukan perubahan desain Beranda/autentikasi atau evaluasi keamanan seluruh aplikasi.

## Perubahan
- Hasil baca hanya diterapkan untuk permintaan terbaru; penggantian tanggal,
  sesi, slot, dan kelas menghapus draft setelah konfirmasi.
- Pencatatan, revisi, serta unduh laporan menunggu data konteks berhasil
  dibaca. Galat jadwal/baris memiliki aksi coba lagi, bukan dianggap data kosong.
- Slot efektif dipilih dari kelas+sesi. `null` berarti hanya tanpa slot,
  sedangkan `undefined` berarti seluruh slot. Data kelas lain tidak menjadi
  sumber status, mapel, revisi atau unduhan.
- Kunci sinkron mencegah klik simpan/revisi ganda dan perpindahan filter
  saat mutasi. Setelah hasil mutasi gagal atau belum pasti, baca ulang
  status tersimpan sebelum memungkinkan percobaan berikutnya.
- Upsert dengan `ignoreDuplicates: true` dan `select("id")` hanya menambah
  entri baru serta menghitung hasil aktual. Ini memanfaatkan kunci unik
  (santri, tanggal, sesi, jadwal) yang ada di migrasi 0001; status lama
  tidak diganti melalui formulir. Konflik tercatat sebagai dilewati.
- Galat jaringan tidak dianggap migrasi kolom hilang. Mapel yang dipilih
  tidak dibuang diam-diam ketika skema belum mendukungnya.

## Regresi lokal
```sh
cd apps/web
node scripts/verifikasi-integritas-kehadiran.cjs
node scripts/verifikasi-status-telat.cjs
npm run typecheck
npm run test:qc
```

Uji browser pada build lokal dengan data/akun fiksi dan respons REST yang
diintersepsi (tidak menyentuh Supabase produksi):
1. Respons tanggal lama ditunda, pindah tanggal: status dan mapel terbaru tetap benar.
2. GET tanggal baru gagal setelah membuang draft: tidak bisa simpan/unduh; coba lagi memulihkan.
3. Tidak ada slot: GET memakai `is.null`, simpan/CSV tepat, data slot historis tidak ikut.
4. GET jadwal gagal: tidak dibaca sebagai tanpa slot, coba lagi memulihkan.
5. Ganti kelas: batal mempertahankan pilihan; konfirmasi memuat slot dan mapel kelas tujuan.
6. Klik ganda dan POST lambat: satu POST; filter terkunci.
7. Entri dibuat pengguna lain sebelum POST: entri lama tetap, hitung entri baru terpisah.
8. POST sukses lalu GET gagal: pesan berhasil tetap jelas; retry hanya membaca.
9. Admin: revisi hanya dari kelas terpilih, tanpa simpan massal.
10. Tanggal kosong: tindakan simpan/unduh diblokir.
11. Wali: akses ke Kehadiran ditolak.

Hasil 11/11 skenario P1 dan 14/14 skenario regresi akademik/akses lama lulus pada browser. Build Next.js dan OpenNext/Cloudflare
lulus menggunakan URL dan kunci dummy. QC lokal 13/18 lulus (12/17 sebelum perubahan;
lima kegagalan baseline tidak berubah), lint masih dua error baseline pada
BerandaMonitoring.tsx.

## Batas verifikasi
Belum membuktikan RLS, constraint/migrasi, transaksi konkurensi PostgreSQL,
ketersediaan email/WA, atau kapasitas puluhan akun di staging/produksi.
Tidak ada migrasi dalam hotfix ini. Uji konkurensi di atas mensimulasikan
catatan pengguna lain pada REST fixture; bukan load test database sungguhan.
Validasi slot/kelas/sesi di sisi database perlu ditangani bersama tahap keamanan
dan skema berikutnya. Jangan menganggap kelulusan P1 sebagai persetujuan rilis.
