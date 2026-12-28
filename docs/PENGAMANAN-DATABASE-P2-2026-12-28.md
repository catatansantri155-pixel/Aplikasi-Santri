# P2 — Integritas data dan otorisasi database (28 Desember 2026)

## Perubahan
- Validasi database pada INSERT kehadiran: santri aktif, slot aktif, jenis sesi dan kelas sesuai. Slot global atau tanpa slot tetap didukung. Kunci SHARE pada santri dan slot selama validasi; indeks penelusuran riwayat slot.
- Slot bersejarah tidak dapat dihapus/dipindahkan kelas atau jenisnya; admin dapat menonaktifkan atau mengubah label/jam dan mapel bawaan. Riwayat lama tidak diubah, termasuk riwayat yang dibuat sebelum validasi.
- Kehadiran tidak bisa UPDATE/DELETE langsung oleh klien; P1 INSERT ON CONFLICT DO NOTHING tetap sah. Koreksi status menggunakan RPC admin dengan log.
- Tautan pengajar dan wali tidak menggantikan peran aktual; penautan lama setelah pencabutan peran tidak boleh membuka data. Pengajar tanpa tautan tidak memiliki akses ke santri.
- Tutup RPC WhatsApp internal dari anon/authenticated, batasi RPC rekap pada admin dan service_role, dan batasi mutasi antrean pada pemicu/worker. Pengiriman tidak diuji dengan WhatsApp nyata.
- Kolom nomor WhatsApp profil tidak lagi dapat dibaca langsung dari klien. Pembacaan nomor sendiri memakai RPC tanpa parameter ID; frontend memiliki fallback untuk database lama. Admin tetap menggunakan tabel wali_whatsapp sesuai kebijakan.
- Sesuai keputusan pemilik, arsip kata sandi lama dan fungsi unduh tetap dipertahankan, tidak dihapus atau diubah. Risiko penyimpanan sandi yang dapat dibaca kembali masih ada; akses admin bukan pengganti penyimpanan kredensial yang aman.

Desain Beranda dan autentikasi tidak diubah.

## Hasil pengujian
- PostgreSQL 17.5 dalam PGlite lokal: 43 migrasi aktual berhasil, termasuk data contoh khusus lingkungan terisolasi. Upgrade dari 42 migrasi dengan catatan historis fiksi mempertahankan checksum data; RPC yang sebelumnya terbuka ditutup.
- 56 assertion RLS/validasi/otorisasi SQL lulus. Migrasi P2 diterapkan ulang dan seluruh assertion dijalankan kembali; status Telat lama juga lulus. Matriks lima peran akademik dan pemulihan backup fisik dummy ke engine baru lulus. Fixture lama ditautkan ke kelas yang sah agar tetap menguji akses sesuai aturan terbaru.
- Regresi browser dengan REST fixture fiksi: 11 skenario P1, 11 skenario lama akademik/akses, dan 3 skenario fitur rangkap/jadwal; serta 4 skenario akses akun (RPC nomor baru, fallback lama, admin, guru); semua lulus pada pengujian akhir. Uji browser belum terhubung ke PostgREST/Auth nyata.
- TypeScript, Next.js build dan OpenNext/Cloudflare build lulus dengan konfigurasi Supabase dummy.
- QC lokal 13/18 skrip (lima kegagalan baseline yang sama dengan P1: kalender-kesehatan, perbaikan-audit, pondok, sesi-peran, UI). Lint dua error aturan ESLint yang belum tersedia pada BerandaMonitoring.tsx, juga sudah ada sejak P1. Tidak diklaim sebagai kelulusan QC menyeluruh.

Menjalankan ulang SQL secara lokal tanpa kredensial, dengan package @electric-sql/pglite 0.3.14 terpasang pada lingkungan uji:
```sh
node supabase/tests/p2-security-local.mjs
node supabase/tests/perbaikan-audit-local.mjs
```
Jika package dipasang di direktori lain, set PGLITE_MODULE ke path absolut modul ESM dist/index.js.

## Urutan aktivasi yang aman
1. Merge kode tidak sama dengan menjalankan migrasi. Verifikasi terlebih dahulu deployment frontend P1/P2 pada lingkungan staging. Frontend harus baru sebelum migrasi: versi lama meminta kolom nomor_whatsapp langsung dan/atau melakukan upsert dengan hak UPDATE. Refresh aplikasi terpasang/PWA serta tab lama. Sediakan jendela perawatan, jangan menjalankan saat petugas memasukkan kehadiran.
2. Ambil backup database sesuai prosedur operator serta verifikasi riwayat migrasi. Jalankan hanya migrasi baru `20261228100000_p2_pengamanan_integritas.sql` pada staging yang sudah memiliki seluruh migrasi sebelumnya, lalu periksa login semua peran, pembatasan REST/PostgREST yang nyata, penyimpanan kehadiran, koreksi, dan antrean dengan worker simulasi. Jangan menjalankan seed contoh 0004 di produksi.
3. Uji akses admin dan guru, wali anak sendiri, peran rangkap/cabut peran, dan autentikasi. Jalankan uji beban pengguna simultan di staging.
4. Migrasi di produksi hanya setelah staging lulus dan operator menyetujui jendela aktivasi. Jangan memulihkan seluruh backup hanya untuk membalik ACL tanpa menilai perubahan data baru; evaluasi rollback terkontrol. Belum ada perubahan terhadap database produksi dalam P2.

PGlite menguji mesin PostgreSQL dan RLS aktual dengan katalog Auth/Storage minimal; bukan bukti konfigurasi Supabase hosted, konkurensi penuh, gateway, email, WhatsApp asli, atau kapasitas puluhan akun. P2 bukan persetujuan rilis produksi.
