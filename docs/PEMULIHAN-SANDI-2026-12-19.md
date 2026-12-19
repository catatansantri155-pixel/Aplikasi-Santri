# Pemulihan kata sandi — pemeriksaan dan aktivasi
## Perbaikan kode
- Permintaan email tidak lagi menyatakan berhasil untuk semua galat layanan. Pesan tetap generik, tidak mengungkapkan status akun. Tombol meminta ulang tersedia.
- Tautan TokenHash diverifikasi setelah pengguna menekan konfirmasi; membuka tautan tidak menghabiskan token. Rute lupa/atur/konfirmasi dapat dibuka dari browser email, tanpa menghapus gerbang pemasangan untuk fitur lain.
- Callback PKCE meneruskan `sb_flow_id`, memeriksa tipe recovery dan mengarahkan tautan kedaluwarsa ke pemulihan, bukan login.
- Setelah verifikasi, server membuat penanda recovery HttpOnly 15 menit, terikat sub dan session_id dari claims yang diverifikasi. API tidak menerima sesi login biasa, sesi/akun lain, atau permintaan lintas origin. Setelah sukses penanda dihapus dan aplikasi mencoba mengakhiri sesi pemulihan lokal. Sandi tidak ditulis ke log.
- Formulir tetap menggunakan verifikasi panjang minimal 10 karakter, kesamaan konfirmasi, serta pesan ulang/retry yang aman.
## Aktivasi produksi (belum diverifikasi/diubah otomatis)
1. Supabase Dashboard → Authentication → URL Configuration: pastikan Site URL domain produksi sebenarnya; tambahkan redirect persis yang dipakai aplikasi (`/auth/callback?next=/atur-sandi` dan redirect pendaftaran yang sudah ada). Untuk SDK yang menambahkan parameter `sb_flow_id`, pastikan aturan allowlist mengizinkan parameter dinamis tanpa memperluas domain/route; ikuti dokumentasi redirect URL Supabase. Jangan gunakan wildcard lintas domain.
2. Authentication → Email Templates → Reset Password: salin HTML dari `template-email/reset-password.html`. Inti tautannya adalah `{{ .SiteURL }}/konfirmasi-email?token_hash={{ .TokenHash }}&type=recovery`. Ini memungkinkan pembuka email menggunakan browser/perangkat berbeda dari aplikasi peminta; link PKCE lama membutuhkan verifier yang sesuai.
3. Authentication → SMTP Settings: gunakan SMTP khusus produksi dengan pengirim terverifikasi dan batas kirim sesuai kebutuhan; SMTP bawaan terbatas ke alamat tim dan rate limit rendah. Nonaktifkan tracking tautan yang bisa mengubah URL autentikasi.
4. Gunakan akun uji yang dikuasai admin (jangan akun pengguna asli). Minta reset dari PWA, cek inbox/spam dan Auth logs, buka pada browser berbeda, tekan konfirmasi, simpan sandi baru, lalu masuk dengan sandi baru. Uji satu tautan kedaluwarsa dan satu sudah dipakai. Jangan simpan token, sandi, atau email asli di bukti publik.
5. Catat hasil aktual di UJI-PERANGKAT-DAN-EMAIL.md. Pengujian dummy lokal bukan bukti email benar-benar terkirim.
## Rujukan
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/sessions/pkce-flow
- https://supabase.com/docs/guides/auth/redirect-urls
