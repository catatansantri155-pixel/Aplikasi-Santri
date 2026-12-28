# P3 — Stabilitas, performa dan ketahanan aplikasi (28 Desember 2026)

## Perbaikan
- Bedakan sesi yang memang berakhir, profil belum terdaftar dan kegagalan layanan. Beranda, login, akun dan penjaga modul menyediakan pemulihan ketika layanan gagal; tidak menganggap gangguan jaringan sebagai logout. Hasil profil akun sebelumnya tidak digunakan setelah sesi berubah. Permintaan profil yang sedang berjalan untuk token yang sama berbagi satu pekerjaan; tidak menyimpan cache peran lintas navigasi.
- Batas waktu Auth 12 detik, REST 25 detik, Storage 60 detik per fetch, dan pemeriksaan sesi 15 detik. Tidak mengulangi mutasi otomatis. Fallback browser lama membatasi sampai header; batas waktu bukan jaminan bahwa transaksi di server dibatalkan.
- Pembatasan daftar anak/kelas dilakukan sedini mungkin pada query, dengan pengecekan lokal tambahan; kesalahan identitas tidak membuka akses. Beranda mengambil daftar santri hanya saat pencarian dipakai.
- Ikon menu tetap sama secara visual. Modul ikon base64 188.277 byte menjadi referensi aset lokal 606 byte (selisih 187.671 byte kode sumber, bukan klaim ukuran transfer terkompresi atau penghematan waktu pasti). Gambar slideshow dimuat bertahap, gambar gagal dilewati, dan gambar terakhir tetap tampil.
- Guard sinkron mencegah submit ganda pada autentikasi, setoran/ujian Hifzh, nilai harian/ujian Diniyyah dan Ekstrakurikuler. Retry setoran memakai UUID yang sama dan hanya mengakui duplikat yang isinya cocok persis; tidak menimpa data. Belum semua operasi aplikasi memiliki protokol idempotensi lintas perangkat/sesi.
- Service worker v3 memiliki fallback navigasi offline dengan batas tunggu 20 detik, tidak menyimpan data privat. Pembaruan menawarkan refresh manual (bukan memaksa me-reload saat mengisi formulir); boundary galat React memiliki opsi pemulihan.
- Lima skrip QC lama diperbarui untuk perilaku fitur yang telah disetujui (peran/modul ekstrakurikuler, aset lokal, slideshow, pemilih santri, profil/wali), dengan pemeriksaan fungsional dan akses tetap berlaku. Dua kesalahan lint lama diperbaiki. Tambahan verifikasi ketahanan dan smoke test HTTP lokal.
- Tidak ada perubahan skema/database produksi, desain Beranda atau autentikasi, dan arsip kata sandi yang dipertahankan atas keputusan pemilik pada P2.

## Hasil pengujian terisolasi
| Pemeriksaan | Hasil |
|---|---|
| TypeScript | Lulus |
| ESLint | Lulus |
| QC lokal | 19/19 skrip; 8 assertion ketahanan baru termasuk di dalamnya |
| Next.js build produksi (Supabase dummy) | Lulus |
| OpenNext Cloudflare build (Supabase dummy) | Lulus |
| PostgreSQL 17.5 lokal/PGlite | 43 migrasi, 56 assertion P2, pengulangan migrasi/assertion dan regresi Telat lulus |
| Chromium dengan REST/Auth dummy | 34/34 skenario: 11 kehadiran, 11 akademik/akses, 3 fitur rangkap/jadwal, 4 nomor profil, 5 ketahanan baru |

Lima skenario Chromium baru: kegagalan profil pada Kehadiran lalu retry; kegagalan Auth pada Beranda lalu retry; pencarian Beranda mengambil data sesuai kebutuhan; slideshow melewati gambar gagal; klik ganda setoran dengan respons hilang, retry UUID sama hanya menyimpan satu baris. Dua proses Chromium yang bersamaan awalnya gagal meluncurkan executable yang sama; rerun berurutan lulus. Tidak ada permintaan ke layanan produksi; skenario browser menggunakan intersepsi API dummy, bukan PostgREST/Auth hosted. Uji PWA pada QC memakai simulasi komponen/worker, bukan bukti PWA di semua perangkat.

### Smoke HTTP lokal
Server Next.js produksi pada loopback, enam rute/aset GET tanpa autentikasi maupun mutasi. Satu percobaan per tingkat setelah warm-up.

| Permintaan serentak | Sukses | Gagal | p95 |
|---:|---:|---:|---:|
| 10 | 10 | 0 | 56 ms |
| 25 | 25 | 0 | 156 ms |
| 50 | 50 | 0 | 200 ms |
| 100 | 100 | 0 | 189 ms |

Total 185/185 permintaan sukses; hasil laptop/server lokal, bukan SLA produksi. Tidak mengukur login, koneksi jaringan pengguna, DB, antrean, atau 100 akun aktif.

## Menjalankan kembali
Dari apps/web: npm run typecheck; npm run lint; npm run test:qc; npm run build; npm run build:cf. Gunakan konfigurasi Supabase dummy pada build pengujian. Jalankan server terisolasi pada 127.0.0.1:3188 kemudian node scripts/uji-beban-lokal.mjs (skrip menolak URL non-loopback). SQL lokal menggunakan petunjuk P2. Jangan menjalankan seed dummy pada produksi.

## Gerbang berikutnya (P4)
- Pastikan deployment frontend baru dan migrasi P2 pada staging mengikuti urutan aman dalam dokumen P2. Tidak ada migrasi baru di P3 dan migrasi hosted P2 belum diverifikasi. Arsip kata sandi yang dapat dibaca tetap merupakan risiko terbuka.
- Uji akun fiksi di Auth/PostgREST nyata pada staging, seluruh hak akses, pemulihan sandi/email, perangkat mobile/PWA online-offline dan jalur laporan.
- Uji pengguna bersamaan 10/25/50/100 dengan login, baca, tulis dummy dan data terisolasi; ukur latency, error, RLS, konflik, duplikasi, dan kuota. Siapkan logging/error tracking, backup terverifikasi, rollback serta panduan operasi.
- Jangan menyatakan aplikasi bebas crash atau siap produksi hanya karena build, QC dan smoke test lokal lulus.
