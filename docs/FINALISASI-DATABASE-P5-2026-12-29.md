# Finalisasi database produksi P5 — 29 Desember 2026

## Aktivasi dan verifikasi
- Proyek Supabase aplikasi-santri terverifikasi ACTIVE_HEALTHY. Endpoint web setelah perubahan: release p5-2026-12-29, status ok, liveness-only.
- Dashboard backup menampilkan backup fisik 28 Desember 2026 16:36:07 UTC (23:36:07 WIB) serta enam backup sebelumnya. Backup tidak mencakup objek Storage, dan restore hosted tidak diuji. Tidak ada perubahan terhadap Storage/data baris dalam migrasi ini. Metadata 28 fungsi, 5 tabel dan 1 policy P2 dicatat sebelum perubahan untuk pemulihan terarah, tanpa mengekspor baris pengguna. Jangan melakukan restore penuh tanpa mengevaluasi data yang berubah sejak backup.
- P2 diterapkan via Supabase Management/MCP pada 29 Desember 2026, versi remote 20261229030755 (file repo 20261228100000_p2_pengamanan_integritas.sql, sumber blob 6aebed41e34cd19100f039186b4434a7da10ba79, dengan batas waktu lock/statement saat aktivasi). Karena versi historis remote dan repo berbeda, **jangan menjalankan seluruh migrasi lama dengan db push tanpa rekonsiliasi**; cek objek dan histori terlebih dahulu.
- Optimasi berikutnya terdaftar di produksi dengan versi 20261229030949_p5_optimasi_rls_indeks.sql. Batas lock 3s; tidak menghapus indeks atau data.
- 2 trigger integritas, RPC nomor sendiri, index slot, pembatasan RLS peran aktual; akses eksekusi anon/auth ke 21 helper WhatsApp internal turun menjadi 0. Worker service_role tetap memiliki izin pengiriman.
- 20 indeks FK baru, 40 policy menggunakan initplan auth.uid(), 8 fungsi format dikunci search_path. Advisor tidak lagi melaporkan anon SECURITY DEFINER, search path mutable, initplan RLS, dan FK tidak terindeks.
- 38/38 tabel publik memakai RLS; jumlah policy 143. Jumlah 12 tabel pembanding (termasuk Auth dan Storage metadata) sebelum/sesudah sama. Arsip kredensial tetap dipertahankan sesuai keputusan pemilik.
- Uji lokal PGlite 44 migrasi, 56 assertion P2, hasil 8 formatter tetap sama, metadata policy tetap sama, reapply optimasi, regresi Telat lulus.
- Pengujian hosted: transaksi READ ONLY, klaim sesi dibatasi dalam transaksi, 51 profil dari 6 peran utama diperiksa untuk scope santri, kehadiran, dan arsip; himpunan yang terlihat sesuai dengan role, link kelas dan wali. Tidak mengambil isi arsip atau mengeluarkan identifier pengguna. Tidak menguji login/email/WhatsApp nyata dengan akun asli.

## Sisa advisor dan batas rilis
- 12 SECURITY DEFINER functions authenticated merupakan helper RLS atau RPC berotorisasi yang digunakan aplikasi; jangan menutupnya tanpa pengujian arsitektur. 8 policy permissive tumpang tindih perlu kajian lanjutan, bukan bukti bypass. Indeks belum terpakai tidak dihapus; sebagian baru terpasang. Auth pool allocation info tetap.
- Proteksi sandi bocor membutuhkan Supabase Pro atau lebih tinggi menurut dokumentasi password security. Tidak ada upgrade atau perubahan billing. Arsip sandi lama masih berisiko, fitur tetap dipertahankan berdasarkan arahan pemilik.
- Dashboard sebelumnya menampilkan Egress Exceeded dan masa tenggang hingga 18 Januari 2027; pantau dan selesaikan pembatasan sebelum memperluas penggunaan.
- P5 liveness web, RLS hosted dan database telah diverifikasi, tetapi belum ada load test Supabase hosted terisolasi dengan 100 pengguna, Auth/SMTP nyata, push/WhatsApp nyata, serta perangkat iOS/Android fisik. Lakukan pilot terbatas, pemantauan log dan uji layanan tersebut sebelum klaim siap produksi penuh.
