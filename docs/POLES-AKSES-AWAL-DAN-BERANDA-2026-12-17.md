# Penyempurnaan akses awal, panduan, dan Beranda — 17 Desember 2026

## Ruang lingkup

- Loading akses awal dan lima rute autentikasi memakai indikator yang sama, tanpa logo/nama berulang, dengan status aksesibel dan preferensi reduced motion. Komponen skeleton halaman disesuaikan.
- Pengunjung dari tautan mendapat halaman pemasangan PWA dengan aksi utama, petunjuk sesuai perangkat, dialog bantuan, dan informasi pembukaan aplikasi dari ikon. Prompt pemasangan native dipakai jika browser menyediakannya. Tautan konfirmasi email dan pemulihan sandi tetap dapat diselesaikan.
- Lima langkah sambutan memakai ilustrasi lokal yang berbeda, progres, judul dan teks yang ringkas, navigasi kembali/lanjut/lewati; akhir sambutan menuju login.
- Panduan sesudah login mempertahankan 12 langkah sesuai peran; ikon, teks, posisi sorot dan tombol lebih jelas, panel dapat menggulir isi tanpa menyembunyikan aksi, termasuk lebar 320 px dengan teks besar.
- Beranda mempertahankan hero, menu, pencarian, pengumuman dan navigasi yang disetujui. Pratinjau riwayat aktivitas dihapus, termasuk setoran dan catatan terakhir serta ringkasan aktivitas anak. Untuk wali, "Anak Saya" tetap menjadi tautan ke detail yang diizinkan. Request riwayat/statistik lintas modul tidak lagi dilakukan oleh Beranda; data historis di halaman modul asal tidak dihapus.
- Formulir autentikasi, logika autentikasi, kebijakan RLS, migrasi database dan halaman modul riwayat tidak diubah.

## QC

| Pemeriksaan | Hasil |
|---|---|
| ESLint | Lulus |
| TypeScript | Lulus |
| Skrip QC lokal | 15/15 |
| Chromium: loading SSR terang/gelap | 2/2 |
| Chromium: pemasangan PWA (simulasi), bantuan, 5 sambutan menuju login | 4/4 |
| Chromium: panduan 12 langkah, Beranda tanpa riwayat dan pencarian | 15/15 |
| Next.js + bundel OpenNext Cloudflare | Lulus |

Matriks Chromium: 320 px (termasuk teks besar), 390 px, desktop 1280 px; tema terang dan gelap. Lima peran: admin, musyrif, wali, pengajar hifzh, pengajar diniyyah. Data dan respons backend dummy di browser lokal. Tidak ada koneksi ke database produksi, migrasi, atau deploy. Pemeriksaan UI memastikan layout, tombol dan tidak adanya request riwayat dari Beranda; tidak menggantikan pengujian RLS end-to-end pada staging terisolasi.

## Verifikasi ulang lokal

```sh
cd apps/web
npm run lint
npm run typecheck
npm run test:qc
npm run build:cf
```

Pemasangan PWA aktual ke layar utama Android/iOS dan perilaku prompt native pada perangkat fisik tetap perlu smoke test sebelum rilis. Pengujian otomatis mensimulasikan mode standalone; tidak mengonfirmasi instalasi OS atau sinkronisasi Supabase nyata.
