# P4 — Beban pengguna dan kesiapan operasional (28 Desember 2026)

Status: **pengujian lokal terisolasi lulus; gerbang staging nyata dan aktivasi produksi belum lulus/diverifikasi**. Tidak mengubah UI Beranda/login, tidak membuat migrasi baru, tidak menyentuh database/akun produksi, tidak mengirim WhatsApp atau email nyata.

## 1. Beban terautentikasi lokal
Runner `supabase/tests/p4-beban-lokal.mjs` membuat mesin PostgreSQL/PGlite disposable, menjalankan 42 migrasi asli (seed 0004 sengaja dilewati), menyiapkan 100 akun dan 120 santri fiktif. Enam peran utama, ditambah kasus rangkap Hifzh+Diniyyah+Wali. Token simulasi lokal acak, transaksi memakai `SET LOCAL ROLE authenticated` dan `auth.uid()` dengan RLS aktual. Tidak memuat variabel DB hosted; hanya server loopback.

| Sesi bersamaan | Lulus | Gagal | p95 alur lengkap | Puncak permintaan/antrean DB |
|---|---:|---:|---:|---:|
| 10 | 10 | 0 | 1,086 ms | 10/10 |
| 25 | 25 | 0 | 2,437 ms | 25/25 |
| 50 | 50 | 0 | 4,817 ms | 50/50 |
| 100 | 100 | 0 | 10,038 ms | 100/100 |

185/185 alur peserta lulus. 1.751 permintaan HTTP: 1.100 respons 200, 223 respons 201, 188 respons 401, 185 respons 403, 55 respons 409; **seluruh penolakan/konflik tersebut disengaja dan diassert**, tidak ada respons 5xx. p95 adalah waktu login, baca profil/data, operasi yang diizinkan, percobaan yang ditolak, dan logout per peserta, bukan waktu satu request. Cohort menyinkronkan permintaan profil supaya benar-benar mencapai puncak antrean yang ditulis. Mesin embedded memproses transaksi pada satu koneksi, bukan pengujian kontensi PostgreSQL multi-koneksi. Layanan token lokal bukan GoTrue atau PostgREST sesungguhnya. Latensi tidak dapat diproyeksikan menjadi SLA atau kapasitas hosted.

Hasil verifikasi akhir: 134 baris kehadiran (40 seed khusus revisi, 93 baru dalam cohort, satu hasil konflik), 19 log revisi, 55 setoran Hifzh, 37 nilai Diniyyah, 19 Ekstrakurikuler, 18 catatan; hitungan tepat, nol status lama tertimpa. Satu slot yang diperebutkan dua pengajar memiliki tepat satu insert dan satu konflik yang tidak menimpa pemenang. Uji UUID setoran sama vs payload berubah; akses baca per santri/kelas/modul; penolakan tulis wali/musyrif yang tidak berwenang; akun rangkap dilarang menulis anak sendiri; pencabutan peran aktif mencabut akses lama; login salah, token tidak valid, logout.

Backup fisik fiksi 4.228.716 byte dipulihkan ke mesin baru: checksum 10 tabel sesuai, batas baca/tulis wali setelah restore sama. Ini bukan backup Auth/Storage/Supabase hosted dan tidak membuktikan RTO/RPO yang sebenarnya.

## 2. Ketahanan web dan PWA
- Service worker cache v4: hanya membuka cache saat install. Lookup saat fetch tidak membuat ulang cache versi lama yang sudah dihapus.
- Chromium nyata pada viewport 320 dan 390 px; mode aplikasi terpasang disimulasikan. Pengujian worker update aktual (skrip berubah, prompt, draft belum disimpan tetap ada, pilih Nanti, cache lama hilang); navigasi offline menampilkan UI publik, logo tetap tersedia, tidak menampilkan data privat, sambung ulang + Coba lagi memulihkan modul. Gerbang pemasangan dan petunjuk browser biasa berfungsi. Alur UI lupa/reset sandi dummy, validasi konfirmasi salah, sesi kedaluwarsa tanpa formulir.
- Batas waktu transport juga digunakan oleh klien server dan API admin, bukan hanya browser (Auth 12 dtk, REST 25 dtk, Storage 60 dtk per fetch; REST retry otomatis dimatikan). Timeout belum membuktikan transaksi server dibatalkan. API admin membedakan layanan Auth terganggu (503) vs sesi ditolak, dan memperingatkan agar memeriksa status akun saat hasil pembuatan/reset belum terkonfirmasi.
- Endpoint GET `/api/health` => 200, scope `liveness-only`, `Cache-Control: no-store`. Tidak menyatakan DB, email, worker WhatsApp atau Auth sehat. Tidak menyediakan rincian konfigurasi.
- Event log server `santri.server_error` hanya kategori dan `santri.api_unavailable` hanya status 5xx. Tidak memasukkan URL/query, exception, payload, token, header, atau identitas. Log bawaan platform tetap di luar kontrol event ini; batasi hak akses log, retensi, jangan aktifkan capture payload/request penuh. Pengaturan pemantauan/alert Cloudflare belum diaktifkan dari sini.

## 3. Reproduksi dan QA
- Dari root repo: install @electric-sql/pglite di lingkungan uji, jalankan `node supabase/tests/p4-beban-lokal.mjs` (atau gunakan `PGLITE_MODULE` dengan path modul ESM PGlite). Uji sebelumnya menggunakan PostgreSQL 17.5 embedded.
- Dari apps/web: `npm run typecheck`, `npm run lint`, `npm run test:qc`. Build Next.js serta OpenNext/Cloudflare dengan konfigurasi dummy.
- Chromium: build disposable dengan `NEXT_PUBLIC_SUPABASE_URL=https://stage4-qa.supabase.co` dan kunci dummy. Jalankan production server hanya di 127.0.0.1:3188. Install Playwright dan browser Chromium di lingkungan uji (bukan dependensi aplikasi produksi). Jalankan `P4_DUMMY_BUILD=1 node scripts/uji-pwa-browser-lokal.cjs`; opsional `PLAYWRIGHT_MODULE` ke paket Playwright/path absolut, `CHROMIUM_EXECUTABLE` ke browser, `P4_WEB_URL` ke loopback port lain. Intersepsi browser memblokir sumber eksternal selain API dummy yang dipalsukan; tidak menggunakan cookie/akun asli. Jangan arahkan runner ke proxy produksi.
- Hasil QC lokal: 20/20 skrip, TypeScript dan lint lulus. Unit API admin menguji token, lima peran ditolak, kegagalan layanan tanpa otomatis mengulang, validasi, rollback profil dan arsip. Unit operasional mengecek liveness/no-store dan redaksi log; runner staging menolak eksekusi langsung dan folder non-QA. Build Next.js dan OpenNext Cloudflare lulus. Regresi browser P3 diulang pada build P4: 34/34 lulus, ditambah 7 skenario PWA/pemulihan; actual API HTTP 3/3 (health, pemulihan tanpa sesi, POST lintas origin ditolak).

## 4. Staging nyata — gerbang yang masih terbuka
CLI `supabase`, Docker dan `psql` tidak tersedia di lingkungan saat P4 dan proyek hosted staging tidak tersedia. Tidak menjalankan beban terhadap database produksi atau membuat akun di sana. Runner tambahan untuk Auth dan PostgREST sungguhan sudah disiapkan pada stack Docker lokal, tetapi **belum pernah dieksekusi end-to-end**. Jalankan di komputer dengan tiga dependensi:
1. Dari apps/web, `npm run qa:staging -- --check`. `npm run qa:staging -- --prepare`; masuk ke folder temporer yang dicetak, jalankan `supabase start` **tanpa link**. Hanya seed fiktif. Runner menolak DB yang sudah mempunyai akun, santri non-contoh, URL non-loopback, atau folder tanpa marker QA.
2. `npm run qa:staging -- --run <folder QA baru>` untuk Auth, akses SQL, Storage dan kredensial fixture terisolasi (opsional `--browser-credentials`, jangan unggah). Peran pengajar dan musyrif ditautkan ke kelas; peran Ekstrakurikuler disertakan.
3. Siapkan stack QA baru terpisah dari langkah 2; `npm run qa:staging -- --load <folder QA baru>` membuat 100 akun Auth fiksi dan memakai SDK Supabase/REST aktual, dengan pembatasan origin loopback, mengukur 10/25/50/100 alur secara bertahap. Tidak menonaktifkan batas Auth; berhenti bila tahap gagal. Ini belum tervalidasi pada stack lokal nyata, periksa hasil/error rate-limit, kuota, serta latensi sebelum melanjutkan. Kredensial dibuat di memori dan tidak dicetak. Jangan menjalankan di hosted atau menautkan proyek. Data dummy tinggal di stack, hentikan stack khusus QA sesuai prosedur lingkungan.
4. Validasi migrasi P2 pada staging terlebih dahulu, termasuk frontend baru sebelum migrasi. Ikuti docs/PENGAMANAN-DATABASE-P2-2026-12-28.md. Cek email reset sungguhan dengan akun uji yang dikuasai operator, login kembali; Android/iOS perangkat fisik, PWA install, offline, update; uji CSV/PDF dan semua peran. Cek transaksi keuangan/perizinan bersamaan, kuota dan rate limits Auth/REST, worker notifikasi dengan gateway sandbox.
5. Jalankan build preflight pada konfigurasi produksi secara terpisah. Verifikasi release/deployment Cloudflare benar-benar berhasil dan versi PWA baru aktif. Merge kode **bukan** bukti deployment atau migrasi.

## 5. Checklist operasi sebelum pengguna nyata
- [ ] Verifikasi deployment frontend baru dan migrasi P2 pada staging; run hasil audit hak akses lintas role, seed tidak ikut produksi.
- [ ] Simpan backup hosted terverifikasi sesuai fasilitas plan; latihan restore ke lingkungan lain (Auth, data DB, Storage dan konfigurasi, bukan hanya satu tabel). Catat RPO/RTO yang disepakati operator.
- [ ] Monitoring uptime tiap 1–5 menit pada /api/health; alert bila tiga cek berturut-turut gagal. Pantau terpisah error/latensi Supabase dan Auth, koneksi/kuota database, antrean worker; threshold awal usulan: nol pelanggaran RLS/duplikasi, tidak ada 5xx tak terduga, p95 permintaan baca/tulis wajar sesuai baseline staging dan tautan/reset email berhasil.
- [ ] Cek dashboard log Cloudflare dan Supabase; akses minimal operator, redaksi, retensi terbatas. Jangan merekam token, password, nama santri/wali, URL sensitif, atau file laporan.
- [ ] Uji pilot tertutup untuk akun pengurus uji, termasuk pengisian data dan koreksi, lalu tambah pengguna bertahap. Jika error 5xx/timeout berulang, hentikan perluasan, dokumentasikan waktu/fungsi/ID insiden tanpa PII, periksa incident log, rollback frontend ke versi telah diuji apabila perlu. Jangan me-restore seluruh database produksi untuk membatalkan ACL; evaluasi perubahan data setelah backup terlebih dahulu.
- [ ] Risiko arsip kata sandi yang dapat dibaca kembali (dipertahankan atas keputusan pemilik di P2) tetap terbuka. Batasi unduhan/admin, jangan simpan CSV/PDF dalam tempat publik; rencana penggantian dengan kredensial sementara sekali pakai masih direkomendasikan.

Tidak ada klaim bebas crash, siap penuh untuk 100 akun hosted, atau SLA. Rilis untuk penggunaan nyata masih menunggu gerbang di atas.
