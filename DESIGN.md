# Aplikasi Santri — Design Direction

<!-- ryux-context -->
## Produk dan tujuan
Aplikasi pengelolaan santri dengan beragam peran dan alur akademik. Arah desain harus berasal dari perilaku dan kebutuhan yang benar-benar tampak di kode atau dokumentasi, bukan asumsi.

## Pengguna
Peran yang tercatat dalam QA: Admin, Pengasuh, Musyrif, Pengajar, Santri. Detail hak akses yang benar harus mengikuti kode dan kebijakan database, bukan ditentukan lewat desain.

## Arah UI/UX
- **Mobile-first**, tampilan ringkas, konsisten, mudah digunakan dalam kegiatan rutin.
- Pertahankan identitas, struktur, tipografi, warna, dan komponen yang sudah ada sampai audit visual memberikan alasan spesifik untuk perubahan.
- Navigasi dan tombol harus jelas, tidak menggandakan CTA utama.
- Setiap alur perlu state normal, kosong, loading, gagal, berhasil, dan tanpa izin bila relevan.
- Dukung mode terang/gelap, zoom teks, fokus keyboard, target sentuh yang mudah diakses, dan kontras yang layak.
- Hindari dekorasi yang memperberat aplikasi dan hindari placeholder yang terlihat sebagai data asli.

## Bukti dan batasan
Sumber awal: kode repository dan `docs/qa/` pada branch QA. Belum ada riset pengguna terverifikasi yang disertakan dalam dokumen ini. Angka, data pengguna, identitas, peraturan internal, dan klaim operasional tidak boleh direka.

## Evaluasi
Audit ukuran 320, 390, 768, 1280, dan 1920 px; cek mode terang/gelap, status komponen, konsistensi tata letak, aksesibilitas, alur lima peran, serta lint/typecheck/build. Uji staging terpisah diperlukan untuk memastikan Auth/RLS/Storage/persistensi; simulasi browser lokal bukan bukti integrasi produksi.

## Pertanyaan terbuka
- Identitas visual resmi dan design tokens final perlu dikonfirmasi dari kode dan tampilan aktual.
- Prioritas perbaikan per halaman harus berdasarkan temuan visual dan fungsional.
- Uji Auth/RLS/Storage/PWA end-to-end dalam staging belum dinyatakan selesai.
<!-- ryux-context -->
