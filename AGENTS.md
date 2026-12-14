# Instruksi agen — Aplikasi Santri

<!-- ryux-rules:start -->
## RYUX Design Intelligence

Untuk perubahan UI/UX, copy antarmuka, desain responsif, frontend, aksesibilitas, dan review visual, gunakan skill **RYUX Design Intelligence** dari `ryuxdsgn/design-intelligence` (MIT): https://github.com/ryuxdsgn/design-intelligence.

**Instalasi skill pada lingkungan agen pengembang:** jalankan dari root repo `npx @ryuxdsgn/design-intelligence install --agent codex` (atau pilih agent yang benar di Work). Periksa hasil dengan `npx @ryuxdsgn/design-intelligence check`. Jangan menganggap instruksi ini sebagai bukti bahwa CLI sudah terpasang; cek keberadaan `.codex/skills/ryux/SKILL.md` terlebih dahulu. Jangan jalankan kode pihak ketiga tanpa meninjau paket, versi dan perubahan yang akan dibuat.

Alur wajib untuk review/pengembangan desain: Understand -> Frame -> Explore (bila perlu) -> Evaluate -> Build & critique -> Verify. Mulai dari bukti kode/desain saat ini, bukan mengganti semua UI secara spekulatif. Pisahkan temuan yang terukur, inferensi, dan hal yang belum diketahui. Baca `DESIGN.md` sebelum perubahan UI.

Prioritas spesifik aplikasi: first-mobile; konsistensi tipografi, token warna, kartu, jarak, dan ikon; keyboard/focus dan target sentuh; aksesibilitas serta kontras; light/dark theme; halaman dan navigasi berdasarkan lima peran; seluruh status loading, empty, error, success; kelancaran pada 320/390/768/1280/1920 px. Jangan mengarang data santri, prestasi, nilai, peraturan pondok, hak akses, ataupun fitur yang tidak ada.

**Keamanan/QA:** lakukan semua perubahan di branch terpisah; jangan mengubah data Supabase produksi, jangan deploy, jangan merge PR #25 sebelum QA Auth, RLS, Storage, persistensi, dan PWA teruji. Jalankan lint, typecheck, build, serta cek visual di browser dan laporkan yang belum terverifikasi. Jangan menambahkan dependensi runtime UI hanya demi skill.
<!-- ryux-rules:end -->
