# Tahap 9 — staging dan kesiapan rilis
Tanggal: 17 Desember 2026. Baseline: main setelah Tahap 8. Tidak memakai database produksi, tidak mengubah migrasi atau desain Beranda/autentikasi, tidak deploy.

## Perubahan yang dapat ditinjau
- Endpoint admin: Bearer wajib, body JSON objek dibatasi 8 KiB aktual, batas nama/surel, respons no-store. Kegagalan pembatalan Auth tidak lagi dilaporkan sebagai sukses; kegagalan arsip tetap tidak membatalkan akun.
- Konfirmasi surel: body JSON objek dibatasi 4 KiB aktual, no-store untuk semua hasil. Desain dan tujuan konfirmasi/pemulihan tidak berubah.
- PWA: aset publik yang sudah diprecache dapat dimuat offline, termasuk logo. Cache versi 2 tetap tidak menyimpan API, halaman akun, RSC, atau Supabase. Cache lama milik aplikasi dihapus saat aktivasi.
- CSP staging: hanya dengan SANTRI_STAGING_LOCAL=1, URL HTTP loopback berport eksplisit ditambahkan ke img/connect-src; tanpa flag CSP produksi tetap sama.
- Skrip preflight rilis memeriksa bentuk URL dan kunci publik; tidak memvalidasi koneksi/tanda tangan. Tidak mengubah perintah deploy lama.
- Runner isolasi: folder sementara baru, Supabase status lokal, alamat loopback default dan database dummy kosong sebelum pembuatan akun. Tidak melakukan link, reset, push, atau deploy. Menggunakan Auth/REST/Storage nyata bila prasyarat tersedia.

## Checklist pengujian lokal (di lingkungan pengerjaan)
- [x] Next.js production build.
- [x] Lint, typecheck, 15 skrip test:qc (termasuk handler admin menggunakan mock Supabase).
- [x] Chromium mobile 390 × 844: gerbang PWA, registrasi/kontrol service worker, manifest standalone, hanya tiga aset publik dalam CacheStorage, navigasi offline, logo terlihat, coba lagi ketika jaringan kembali.
- [x] OpenNext Cloudflare build menghasilkan worker.js.
- [ ] Smoke test Wrangler lokal: emulator gagal startup (uv_interface_addresses / Unknown system error 1); build sukses tetapi runtime belum tervalidasi.
- [x] Preflight menolak konfigurasi kosong dan flag staging; menerima konfigurasi bentuk dummy non-rahasia.
- [ ] Supabase asli, migrasi 22 file dan 13 skrip SQL: BELUM DIJALANKAN. Docker, Supabase CLI, psql tidak tersedia di lingkungan ini.
- [ ] Login real lima peran, signup/OTP/recovery/email, storage RLS aktual, konkurensi dan transaksi real.
- [ ] Backup dan restore penuh yang diverifikasi; pemasangan PWA perangkat Android/iOS nyata.
- [ ] Deploy/preview hosted dan verifikasi runtime secret, redirect email, domain, data sumber dan observabilitas.

## Jalankan staging lokal (komputer dengan Docker)
Prasyarat: Node.js sesuai versi proyek, Docker Desktop aktif, Supabase CLI, PostgreSQL client psql, dependensi web (`npm ci`). Jangan menyalin .env produksi, jangan link project hosted, jangan pakai database asli. CLI menggunakan port standar 54321 dan 54322; hentikan stack lain via pemiliknya jika bentrok, jangan menjalankan stop --all. Gunakan CLI yang menyediakan output `supabase status --output json` dan DB_URL lokal standar. Runner sengaja gagal jika bentuk status tidak cocok.
1. Dari apps/web, jalankan `npm run qa:staging -- --check`. Jika ada prasyarat hilang, berhenti.
2. `npm run qa:staging -- --prepare`; catat folder sementara yang ditampilkan. Skrip menginisialisasi proyek lokal dan menyalin migrasi repo ke folder baru, termasuk seed fiktif.
3. Buka terminal baru di folder QA yang dicetak. Jalankan `supabase start`. Pastikan stack sehat dan migrasi berhasil. Bila gagal, catat versi CLI/DB dan galat tanpa rahasia; jangan memaksa atau menyentuh project hosted. CLI yang makin baru dapat memiliki format status berbeda.
4. Dari apps/web, jalankan `npm run qa:staging -- --run "PATH_FOLDER_QA" --browser-credentials`. Runner akan menolak folder selain hasil --prepare, URL selain loopback, DB bukan postgres port standar, DB berisi akun/seed bukan fiktif. Akun uji enam (lima peran + wali pembanding), autentikasi dengan password, REST, akses anak sendiri/lintas wali, anon, arsip admin, storage akses sendiri/lintas akun, dan semua skrip SQL dijalankan. Kredensial fiktif opsional ditulis hanya di folder QA dalam qa-login-dummy.json; jangan disalin ke Git/Library atau digunakan di produksi.
5. Untuk browser nyata: gunakan local API URL serta ANON/PUBLISHABLE KEY dari `supabase status` di terminal folder QA. Di terminal apps/web, set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY **khusus server dari stack lokal**, serta SANTRI_STAGING_LOCAL=1. PowerShell: `$env:SANTRI_STAGING_LOCAL = "1"`; untuk variabel lain gunakan sintaks sama dengan nilai lokal. Jalankan `npm run build`, lalu `npm run start -- --hostname 127.0.0.1 --port 3000`. Jangan menggunakan .env produksi. Gunakan jendela PWA/standalone untuk akses normal dan Mailpit lokal untuk email uji (cek URL di status). Jangan melewatkan gerbang PWA. Uji login/logout, konfirmasi/ulang token, lupa/atur sandi, menu lima peran, CRUD tiap modul, tautan wali, percobaan akses langsung, transaksi ganda, upload/hapus/batas tipe, duplikat, dan mode offline.
6. Simpan hanya log hasil dan screenshot fiktif tanpa token/kredensial. Setelah pengujian, tutup browser dan dari folder QA jalankan `supabase stop` (hanya stack khusus QA). Bila ingin hapus data stack, pastikan folder dan project id benar terlebih dahulu; jangan gunakan --all. Runner tidak membersihkan otomatis supaya bukti dan akun bisa diperiksa. Untuk pengulangan penuh, buat folder QA baru dan stack baru.
Referensi resmi: https://supabase.com/docs/guides/local-development/cli/getting-started dan https://supabase.com/docs/reference/cli/supabase-db-reset (reset tidak diperlukan untuk folder baru).

## Gate backup/rollback — BELUM LULUS sampai latihan berhasil
1. Catat SHA rilis yang diketahui stabil (main Tahap 8) dan konfigurasi build/runtime, serta versi migrasi sebelumnya. Simpan tanpa nilai secret di Git.
2. Di staging fiktif, buat dump DB dengan versi pg_dump yang kompatibel, lakukan pemeriksaan integritas dan daftar restore (pg_restore --list). Simpan data Auth, relasi public dan kebijakan yang diperlukan; dokumentasikan skema/tabel yang dikecualikan oleh metode backup. Jangan menganggap dump public atau metadata storage sebagai backup lengkap.
3. Ekspor isi bucket storage secara terpisah beserta daftar path/checksum dan metadata, tanpa mempublikasikan arsip. Backup penuh berisi data pribadi dan arsip sandi; penyimpanan dan kunci harus terbatas dan terenkripsi.
4. Pulihkan ke stack lokal kedua yang benar-benar kosong, bukan ke stack sumber. Validasi jumlah tabel/baris, foreign key, akun login, akses lima peran, wali lintas anak, object storage dan checksum, fungsi RPC dan transaksi; ukur waktu pemulihan. Jika ada galat, perbaiki prosedur dan ulangi. Jangan mengevaluasi restore dengan menimpa produksi.
5. Sebelum rilis resmi, pemilik harus memverifikasi backup resmi Supabase yang tersedia pada paketnya, export storage, dan strategi recovery data nyata. Lakukan window maintenance bila perlu. Tidak melakukan migrasi produksi sebelum ada backup teruji dan persetujuan pemilik.
6. Jika versi baru bermasalah: hentikan rilis/pengisian baru sesuai dampak; rollback Worker ke versi terakhir yang tervalidasi setelah cek kompatibilitas schema. Pemulihan database bukan tindakan otomatis; utamakan perbaikan forward atau restore ke target terpisah, lalu rekonsiliasi transaksi. Jangan rollback database dengan menjalankan reset atau migrasi balik tanpa kajian kehilangan data.
7. Sebelum build rilis, bersihkan SANTRI_STAGING_LOCAL dari env, jalankan `npm run preflight:release` dengan URL hosted dan public key tujuan yang benar. Pastikan secret server **bukan NEXT_PUBLIC**, runtime Worker terkonfigurasi. Validasi URL redirect Auth/email serta hak akses di staging hosted (jika tersedia), lalu minta persetujuan deploy. Preflight bentuk saja; bukan bukti koneksi.

## Risiko yang tetap terbuka
- Tabel arsip_kredensial masih menyimpan sandi awal plaintext atas keputusan pemilik sebelumnya. no-store bukan solusi pencurian akses admin/backup. Rekomendasi: pengiriman kredensial sekali pakai, wajib ganti sandi dan penghapusan arsip segera setelah diserahkan; perlu keputusan pemilik sebelum mengubah fitur.
- Migrasi 0004 mengandung seed dummy, repo menandai hanya untuk uji. Jangan mendorong seluruh migrasi ke produksi tanpa menilai riwayat dan memisahkan seed; tahap ini tidak mengubah file migrasi historis.
- Demo tanpa env tetap berfungsi sesuai desain lama. Preflight adalah gate manual, bukan pengganti verifikasi runtime.
- Mock UI dan handler tidak membuktikan RLS, Auth, email atau penyimpanan provider. Runner baru masih belum teruji end-to-end karena prasyarat tidak tersedia.
- PWA Chromium desktop mobile-emulation tidak menggantikan instalasi OS Android/iOS yang sebenarnya.

**Keputusan: belum siap produksi (gate staging belum lengkap). PR hanya untuk review.**
