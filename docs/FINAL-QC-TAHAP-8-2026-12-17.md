# Final QC tahap 8 — 17 Desember 2026

Basis pemeriksaan: main `a5a8621ea69ab94c5df18e866b9a023ea85d0851` (merge tahap 7).

## Perubahan

- Panduan menggunakan tujuh pintu yang benar-benar dirender pada Beranda, dengan satu langkah Lainnya terpisah. Konten langkah manajemen banner dan informasi sesuai peran. Tidak mengubah urutan, gaya, atau jumlah ikon Beranda.
- Pesan akses dibatasi tetap memakai penjaga peran sebelumnya; tautan kembali menjadi tombol sekunder dengan target sentuh minimal 44 px.
- Lima suite regresi memperiksa struktur aktual yang telah disetujui: tanpa logo header auth, urutan menu, letak informasi dan konten pelengkap, jumlah kartu analitik berdasarkan elemen nyata, dan target panduan. Assertion pembatasan akses dipertahankan.
- `npm run test:qc` menjalankan seluruh 13 skrip verifikasi lokal; keluar nonzero jika ada kegagalan. Tidak menyertakan uji Supabase nyata.

## Hasil

| Pemeriksaan | Hasil |
| --- | --- |
| Skrip verifikasi lokal | 13/13 (baseline 8/13, 5 assertion lama tidak mengikuti desain) |
| Lint, TypeScript | Lulus |
| Next.js build (env dummy dan env kosong) | Lulus |
| OpenNext Cloudflare build (env dummy, tanpa deploy) | Lulus |
| Matriks UI Chromium | 232/232 (115 halaman × peran, 69 variasi layout tambahan, 30 auth/onboarding, 18 tanpa sesi) |
| Pemeriksaan ulang setelah tombol akses dibatasi diperbaiki | 92/92 kondisi peran nonadmin; 30 penolakan memiliki tombol 44 px |
| Interaksi Tahap 2–7 | 188/188 (termasuk assertion hak akses) |
| Interaksi autentikasi simulasi | 7/7 |
| Panduan ulang | 10/10 (5 peran × mobile/desktop; setiap 11 langkah dengan target memiliki sorotan) |

Matriks dan interaksi menggunakan data latihan/mode contoh atau sesi dan API mock. Pada halaman yang diuji tidak ada overflow horizontal, gambar gagal termuat, kontrol tanpa nama (berdasarkan pemeriksaan DOM) atau page error. Kalender mempunyai sel tanggal padat dengan alternatif pilih tanggal. Tautan teks autentikasi serta dua kontrol desktop Beranda berukuran kurang dari 44 px; layout lama sengaja dipertahankan sesuai keputusan pemilik. Tidak mengklaim sertifikasi aksesibilitas menyeluruh.

## Gate sebelum produksi

- [x] Build aplikasi dan adapter Cloudflare secara lokal.
- [x] Uji UI portabel, mode terang/gelap, teks besar, lima peran dan data dummy.
- [ ] Instalasi Supabase lokal dengan Docker dan CLI, jalankan seluruh migrasi dan matriks RLS/SQL pada database terisolasi. Lingkungan audit belum menyediakan Docker, Supabase CLI atau PostgreSQL; tidak menggunakan proyek produksi.
- [ ] Uji login/signup, reset, email callback/OTP, pembatasan akses baris dan bucket storage, hak staf, transaksi/revisi serta konkurensi dengan lima akun sungguhan *di staging*, bukan di produksi. Mock tidak membuktikan RLS.
- [ ] Uji PWA instalasi dan pembaruan pada perangkat iOS dan Android, periksa tampilan dan jaringan lambat.
- [ ] Audit arsip kredensial awal: pembatasan, masa simpan, penghapusan setelah serah terima. Jangan menganggap masking visual sebagai enkripsi.
- [ ] Verifikasi env produksi, backup/rollback, smoke test setelah deploy.

Tahap 8 lulus QC lokal; status siap produksi masih menunggu gate staging. Tidak terjadi perubahan database, migrasi, pengaturan Cloudflare, desain autentikasi, atau akses modul.
