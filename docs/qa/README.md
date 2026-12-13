# QA Santri · 14 Desember 2026

**Tahan merge dan rilis.** Basis main 6f1fabd192edcf817488de0200e645014e57e7ec, perubahan deca40b144. Tidak ada deploy atau akses data produksi. Status gabungan GitHub kosong, sehingga versi aktif Cloudflare belum terkonfirmasi.

| Unit hitung | Lulus | Gagal akhir | Belum |
|---|---:|---:|---:|
| [Tata letak](matrix.jsonl) |1650|0|0|
| [Interaksi Chromium](browser.txt) |9|0|0|
| [Skrip komponen dan logika](unit.txt) |13|0|0|
| [Suite SQL lokal](sql.txt) |4|0|0|
| [Lint, typecheck, build, build Cloudflare](build.txt) |4|0|0|
| Kelompok penerimaan di bawah |0|0|25|
| Total 1705 |1680|0|25|

Angka mencampur kombinasi tampilan, skrip dan kelompok penerimaan. Tidak menggambarkan persentase fungsi siap produksi. Kode keluar 0 berarti sukses. Empat skrip lama gagal awalnya. Hasil akhir memakai pengujian ulang. [66 pengulangan Admin](admin-retest.jsonl) sesudah perubahan tidak dihitung dua kali.

## Cakupan dan bukti

Playwright menjalankan Chromium lokal. Browser eksternal tidak menjangkau loopback. Mode terpasang disimulasikan untuk membuka modul. Server Next tanpa konfigurasi Supabase menampilkan enam santri fiktif. Mode ini membuka modul tanpa gerbang peran. Pencarian Alif dan detail, perubahan tema dan teks setelah reload, tambah santri serta kehadiran sementara, hilangnya arsip admin, panduan pemasangan, manifest, daftar tiga aset cache publik dan halaman offline diuji. Pembuatan data di browser hanya berlaku selama sesi.

[Daftar awal](before.png) · [Hasil pencarian](after.png) · [Panduan](install.png) · [Offline](offline.png) · [Admin sebelum](admin-before.png) · [Admin sesudah](admin-after.png)

25 rute termasuk dua pengalihan ke Laporan, masing-masing pada 320, 360, 375, 390, 414, 430, 768, 1024, 1366, 1440 dan 1920 px, tinggi 844, terang dan gelap, kecil, standar dan besar. Pemeriksaan mencakup lebar dokumen, atribut tema dan teks, konten tidak kosong, gambar selesai dimuat yang rusak, galat halaman, konsol dan respons HTTP. Permintaan eksternal diblokir dan ERR_FAILED dikecualikan. Tidak ada galat hidrasi yang tercatat. Sampel navigasi lokal berulang di setiap lebar, median 76 ms dan P95 141 ms. Heap Chromium dibulatkan sehingga belum layak untuk kesimpulan memori. Periksa juga potongan teks internal dan kontras secara manual.

[Beranda 320](home-terang-standar-320.jpg) · [Beranda 1920](home-gelap-standar-1920.jpg) · [Login](login-gelap-besar-390.jpg) · [Laporan](laporan-gelap-besar-390.jpg)

## Temuan dan tindakan

| Prioritas | Reproduksi dan penyebab | Perbaikan dan verifikasi |
|---|---|---|
| Tinggi | Matriks lama mengizinkan admin menambah setoran dan nilai. Kebijakan baca staf lebih luas daripada modul pengajar. | Migrasi scope_academic membatasi empat tabel akademik dan kehadiran. Matriks baru memeriksa larangan admin, hak pengajar dan isolasi baca dua arah. |
| Tinggi | Panel Akun menampilkan area arsip. Route pembuatan akun sebelumnya menyalin kata sandi awal sebagai teks biasa. Tidak ada bukti kebocoran aktual. | Hapus pembacaan dan pencatatan di aplikasi. Respons sekali dengan private, no-store. Migrasi retire_archive mencabut hak aplikasi tanpa menghapus baris. Uji hak kolom dan tabel lokal lulus. Operator perlu merotasi sandi lama yang masih berlaku sebelum rilis. |
| Sedang | Empat skrip mengharapkan urutan menu, target panduan, struktur poster dan label jumlah grafik lama. | Perbarui asersi mengikuti Beranda ringkas, hitung section dan cek isolasi menu. 13 skrip lulus tanpa mengubah desain Beranda atau autentikasi. |

[Hasil PGlite](database.txt) memakai migrasi lokal dengan pengganti Auth dan Storage. Data sementara mencakup 30 santri, tiga kelas, dua semester, tiga wali kelas uji dengan masing-masing sepuluh anak, catatan dan nilai. Matriks identitas berikut terpisah dari cohort. Transaksi dibatalkan dan mesin sementara ditutup.

| Peran | Bukti lokal |
|---|---|
| Admin | Input awal kehadiran dan empat tabel akademik ditolak. Komponen panel dan hak revisi diperiksa. |
| Hifzh | Setoran, ujian dan kehadiran Hifzh diterima, data Diniyyah dibatasi. |
| Diniyyah | Nilai harian, ujian dan kehadiran Diniyyah diterima, data Hifzh dibatasi. |
| Musyrif | Penulisan setoran, nilai dan ujian ditolak. |
| Wali | Wali uji hanya melihat sepuluh anak tertaut beserta nilai dan catatan. Penulisan akademik ditolak. |

## 25 kelompok penerimaan yang masih terbuka

1–19 memerlukan Supabase staging terisolasi dengan Auth, Storage dan email uji. Setiap alur tulis harus dibaca ulang setelah reload.

1. Login dan logout lima akun
2. Pendaftaran dan verifikasi wali
3. Kehadiran persisten
4. Revisi admin dan log
5. Setoran
6. Ujian Hifzh
7. Nilai harian dan ujian Diniyyah
8. Catatan Musyrif
9. Pengajuan dan keputusan izin
10. Kesehatan
11. Olahraga
12. Tagihan SPP
13. Unggah bukti
14. Verifikasi pembayaran
15. Santri dan semester
16. Pembuatan dan pengelolaan akun
17. Unggah dan hapus foto
18. Perubahan kata sandi
19. Pengumuman dan notifikasi
20. URL langsung, API, RPC, RLS dan Storage lima sesi pada staging
21. Instalasi PWA asli dan pembaruan versi
22. Semua kontrol, banner, validasi, kondisi kosong dan galat serta pemeriksaan visual manual
23. Performa jaringan dan memori jangka panjang
24. Audit secret, cache dan rotasi kredensial historis
25. Verifikasi deployment staging, regresi lengkap dan pembersihan akhir

## Replikasi

Di apps/web tanpa env produksi jalankan npm ci, npx playwright install chromium, npm run build dan npm start -- -H 127.0.0.1 -p 3175. Di terminal terpisah jalankan npm run test:browser. CHROME dapat menunjuk executable Chromium. Jalankan empat berkas supabase/tests/*-local.mjs dengan Node dan PGLITE_MODULE menunjuk dist/index.js dari @electric-sql/pglite 0.6.3. Jangan jalankan fixture di produksi.

## Berkas perubahan deca40b144

- apps/web/.gitignore
- apps/web/package-lock.json
- apps/web/package.json
- apps/web/scripts/browser.mjs
- apps/web/scripts/journey.mjs
- apps/web/scripts/verifikasi-panduan-pwa.tsx
- apps/web/scripts/verifikasi-pondok.tsx
- apps/web/scripts/verifikasi-sesi-peran.tsx
- apps/web/scripts/verifikasi-ui.tsx
- apps/web/src/app/admin/IsiAdmin.tsx
- apps/web/src/app/api/admin/buat-akun/route.ts
- apps/web/src/lib/data/arsip-kredensial.ts
- supabase/migrations/20261214000100_scope_academic.sql
- supabase/migrations/20261214000200_retire_archive.sql
- supabase/tests/cohort.sql
- supabase/tests/matriks_lima_peran.sql
- supabase/tests/perbaikan-audit-local.mjs
