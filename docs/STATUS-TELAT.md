# Status kehadiran Telat (19 Desember 2026)

- Lima status pilihan: Hadir (H), Sakit (S), Izin (I), Alpa (A), Telat (T).
- Telat dipilih manual saat pencatatan kehadiran Hifzh/Diniyyah dan olahraga.
  Bukan status kepulangan terlambat pada alur pengajuan izin keluar pondok.
- Status yang telah tersimpan tetap hanya dapat direvisi melalui prosedur admin
  dengan alasan wajib dan log. Isi kosong massal tidak menimpa Telat.
- Rekap pekanan, semesteran, per santri, kelas, grafik, dan PDF/CSV membedakan
  Hadir tepat waktu dari Telat. Persentase kehadiran = (Hadir + Telat) / total sesi.
- Beranda, autentikasi, RLS, RPC revisi, serta data lama tidak diubah.

## Urutan rilis

1. Di database lokal/staging terisolasi dengan migrasi terdahulu, jalankan
   `supabase/migrations/20261219080000_status_kehadiran_telat.sql` dalam satu
   transaksi. Migration menambahkan satu nilai pada enum dan satu kolom pada
   akhir masing-masing view rekap, mempertahankan `security_invoker=true`.
2. Jalankan `supabase/tests/status_telat_rls.sql` HANYA pada lokal/staging.
   Uji ini membuat data fiksi lalu rollback; menguji simpan, revisi, agregat,
   olahraga, batas pengajar, dan isolasi wali.
3. Setelah lulus dan ada persetujuan pemilik, terapkan migration ke Supabase
   produksi sebelum merilis aplikasi. Tanpa migration, status Telat belum
   bisa disimpan; aplikasi lama tetap kompatibel dengan kolom tambahan.
4. Verifikasi pada aplikasi live: pilih Telat, simpan, buka ulang, cek rekap dan
   unduh laporan. Jangan menggunakan data asli untuk QA.

Uji otomatis lokal menggunakan data contoh dan simulasi browser; PostgreSQL/Supabase
lokal tidak tersedia pada lingkungan pengerjaan ini. SQL staging di atas belum
dieksekusi. Tidak ada perubahan database produksi.

## Hasil QC 19 Desember 2026

- ESLint, TypeScript, Next.js build: lulus.
- `npm run test:qc`: 17/17 skrip lulus, termasuk pengujian baru status Telat.
- Browser Chromium pada mock Supabase: 7/7 skenario (simpan Hifzh, simpan
  Diniyyah, detail wali, revisi admin, rekap, grafik, olahraga); file PDF
  lolos pdfinfo, CSV berisi Telat. Layar 320 px mode gelap + ukuran teks besar
  dan 390 px mode terang tidak mengalami overflow horizontal.
- Uji migration/RLS di PostgreSQL asli masih perlu dijalankan di staging.
