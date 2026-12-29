# P5 — gerbang rilis akhir Aplikasi Santri

Tanggal: 29 Desember 2026. P5 melanjutkan P1–P4, bukan desain ulang. Tidak ada migrasi baru, perubahan visual Beranda/autentikasi, atau perubahan arsip kredensial yang sebelumnya dipertahankan oleh pemilik.

## Perubahan
- Hifzh, Diniyyah, Ekstrakurikuler, Kehadiran dan pemilih santri yang memakai saringan kelas: hanya admin/mode contoh boleh tanpa saringan. Kelas yang benar-benar belum tertaut tetap kosong. Gagal membaca Auth, profil, atau tautan (termasuk tabel migrasi belum ada) menghasilkan galat untuk dicoba ulang, bukan hak tanpa batas atau daftar kosong palsu. RLS tetap pengaman utama.
- Hifzh mengambil cakupan kelas sebelum melakukan query daftar santri; filter di server untuk maksimal 50 ID kelas, dan filter hasil tetap berlaku. Tidak query daftar bila cakupan tidak tersedia atau kosong.
- Perintah `npm run deploy` kini menjalankan preflight dahulu. Memerlukan variabel hosted di lingkungan proses (bukan semata .env.local), menolak URL dan key dummy, env staging lokal, service/secret key publik, JWT anon yang tidak lengkap, tidak sesuai project atau kadaluwarsa. Validasi format saja, bukan verifikasi kriptografis atau koneksi. Alur build dashboard pihak ketiga yang tidak memakai perintah deploy ini perlu memanggil preflight sendiri.
- Endpoint `/api/health` menambahkan penanda `release: "p5-2026-12-29"` untuk membedakan versi web, tetap `no-store`, bukan pemeriksaan DB atau email.
- Regresi cakupan akses ditambahkan ke QC. Skrip `qa:release:http` memeriksa HTTP build Next.js dummy dan penolakan Auth/Admin (tanpa kredensial).
- Simulator HTTP beban P4 kini memiliki keep-alive lebih lama untuk mengurangi race idle socket pada antrean satu koneksi PostgreSQL terisolasi; tanpa retry mutasi atau pengabaian error.

## Ulangi pemeriksaan (lokal, dummy saja)
1. Di `apps/web`, jalankan `npm run typecheck`, `npm run lint`, `npm run test:qc`.
2. **Pada salinan sumber terisolasi, tanpa .env produksi**, jalankan `NEXT_PUBLIC_SUPABASE_URL=https://stage4-qa.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=stage4-dummy-key npm run build`. Mulai Next pada 127.0.0.1:3188 dengan env dummy yang sama, tanpa service key.
3. `QA_DUMMY_BUILD=1 npm run qa:release:http` (boleh mengatur `QA_WEB_URL` ke port loopback yang sesuai). Tidak mengakses host produksi.
4. `npm run build:cf` pada salinan dummy lain; **jangan deploy** hasil dummy.
5. Jalankan harness PGlite dan staging Supabase sesuai dokumen P2/P4. Gunakan Browser/Chromium untuk skenario murid, staf, role rangkap, admin, laporan, PWA dan reset sandi. Uji ulang kegagalan jaringan, klik ganda, akses lintas kelas, draft, mode gelap dan mobile.

## Gerbang sebelum membuka penggunaan luas
- [ ] Verifikasi versi P5 benar-benar tampil di endpoint hosted setelah build/deploy, dengan proyek Supabase yang benar.
- [ ] Periksa riwayat migrasi hosted (terutama `20261228100000_p2_pengamanan_integritas.sql`), policy RLS, fungsi dan grants, serta security advisor. Migrasi yang belum diterapkan jangan ditutup dengan fallback izin luas.
- [ ] Backup DB/Auth/Storage dan rencana rollback yang telah diuji; jangan menimpa data asli.
- [ ] Stack QA Supabase nyata yang terpisah: uji login semua 6 peran dan akun rangkap, scope wali, mutasi dan koreksi perizinan/keuangan, unduhan, signup, email reset/konfirmasi sungguhan menggunakan alamat QA, worker/gateway notifikasi sandbox.
- [ ] Beban 10–25–50–100 pengguna di stack Supabase nyata, periksa kuota/latensi/error rate; jangan melakukan load test pada pengguna nyata.
- [ ] PWA pada Android dan iOS fisik: install/update/offline, akses ulang dan unduhan.
- [ ] Pilot terbatas setelah gerbang di atas lolos dan pemantauan aktif; hentikan perluasan jika akses data salah, mutasi duplikat, 5xx/timeout berulang atau email pemulihan gagal.
- [ ] Risiko arsip kata sandi terbaca kembali yang dipertahankan pada P2 masih terbuka. Batasi admin dan file unduhan; hindari penggunaan ulang sandi. Penggantian menjadi sandi sementara sekali pakai direkomendasikan.

Batas pengujian: simulasi browser memakai Auth/REST tiruan dan data fiksi; PGlite menjalankan PostgreSQL dan RLS aktual tetapi bukan Supabase Auth, Storage, PostgREST atau database hosted. Liveness web bukan bukti kesehatan seluruh layanan. Tidak ada data produksi yang diubah, tidak ada jaminan tanpa crash, dan tidak menyatakan layak produksi luas sebelum gerbang hosted lolos.

## Bukti hasil lokal pada pemeriksaan P5
- TypeScript, ESLint, build Next.js, build Cloudflare/OpenNext: lulus. Tidak ada deploy dummy.
- QC: 20/20 skrip; smoke HTTP: 46/46 pemeriksaan termasuk 32 URL halaman (detail memakai ID fiksi).
- PostgreSQL embedded: 5/5 suite lokal; simulasi 42 migrasi, seluruh 100 pengguna pada gelombang terakhir, 185/185 alur dari 4 tingkat, 1.751 permintaan (status penolakan 401/403/409 sesuai ekspektasi), 0 data tertimpa, checksum restore 10 tabel cocok. Percobaan pertama 99/100 karena satu ECONNRESET; setelah memperpanjang keep-alive harness, ulang penuh lulus, p95 34,439 ms pada 100 (serialisasi satu koneksi embedded dan pengujian lain berlangsung; bukan SLA produksi).
- Browser: 34/34 regresi P3 (jadwal, peran rangkap, akademik, nomor sendiri, jaringan dan mutasi); 7/7 skenario PWA/pemulihan dummy. 265 kasus matriks rute/peran/responsif: 241 awal + 24 wali setelah fixture mendukung RPC nomor sendiri; 15 dari 15 kasus 5 slide onboarding diulang. Skenario lama yang mengharapkan slide ke-6 bukan persyaratan aplikasi. Cek overflow horizontal, image error, JS page error dan endpoint fixture tidak dikenal — bukan bukti semua kriteria aksesibilitas lolos.
- Regresi tombol tambahan: admin/akun 16/16, informasi/menu/banner 17/17; jadwal dan akses admin 4/4; alur catatan, olahraga, kalender, kesehatan, perizinan petugas, pengajuan wali, pembayaran admin, bukti wali, laporan CSV/PDF pondok/kelas/santri, unduhan wali hanya anak tertaut. Fixture lama semula tidak memahami filter PostgREST `in` (dua alur wali salah kosong); uji ulang dengan filter yang benar lolos. Browser memakai data dummy (termasuk mock RPC), bukan hosted.
- URL produksi berhasil dibuka sebelum merge P5, `/api/health` menjawab `ok` dengan kontrak P4. Koneksi Supabase telah dikonfirmasi pengguna; kemampuan pemeriksaan proyek belum tersedia saat audit ini. Belum diketahui status migrasi, advisor, Auth/email, dan kinerja hosted.
- Retest akhir autentikasi 7/7 dan navigasi Ekstrakurikuler 9/9. Skenario pendaftaran memakai nomor WhatsApp dummy wajib dan konfirmasi sandi berbeda, lupa sandi memakai teks respons generik terkini; tidak ada email nyata yang dikirim. Navigasi menunggu profil/halaman siap, bukan penundaan tetap. Selector jadwal telah disesuaikan dengan dua pilihan sesi/kelas baru.
