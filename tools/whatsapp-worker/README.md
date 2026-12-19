# Worker antrean laporan WhatsApp

Jembatan satu arah: tabel Supabase `antrean_whatsapp` -> GOWA lokal
(127.0.0.1:3200, device `pondok`) -> WhatsApp wali. Aplikasi tidak
memanggil gateway; pemicu database yang menulis antrean (migrasi
`supabase/migrations/20261219150000_whatsapp_wali.sql`), hanya bila
saklar di Panel Admin tab Wali menyala dan wali punya nomor.

## Pasang di server pondok

1. Salin `worker_antrean_whatsapp.py` ke `~/workspace/gowa/`.
2. Buat `~/workspace/gowa/worker-antrean.env` (chmod 600, jangan
   masuk repo) berisi:

   ```
   SUPABASE_URL=https://operbxfsplvyqzvliyfj.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service_role proyek aplikasi-santri>
   GOWA_ENV_FILE=/home/hatch/workspace/gowa/gowa.env
   ```

   Bila egress server lewat proxy, tambahkan `HTTPS_PROXY`/`HTTP_PROXY`
   yang berlaku; panggilan ke GOWA lokal selalu tanpa proxy.
3. Pasang unit: salin `gowa-antrean.service` ke
   `/etc/systemd/system/`, lalu `systemctl daemon-reload &&
   systemctl enable --now gowa-antrean`.
4. Cek `journalctl -u gowa-antrean -n 20`. Log tidak memuat isi pesan
   atau nomor penuh.

Unit systemd tidak bertahan melewati pergantian VM; pasang ulang dari
template ini dan segarkan proxy bila perlu. GOWA sendiri dipasang
terpisah (lihat catatan pilot di server).
