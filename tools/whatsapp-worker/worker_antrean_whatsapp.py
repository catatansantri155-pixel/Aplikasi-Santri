#!/usr/bin/env python3
"""Worker antrean laporan WhatsApp Aplikasi Santri.

Menarik antrean dari tabel Supabase `antrean_whatsapp` (service_role),
mengirim satu per satu lewat GOWA lokal (127.0.0.1:3200, device
`pondok`), lalu memperbarui status. Gateway tidak diekspos ke
internet; worker ini satu-satunya jembatan.

Konfigurasi lewat environment (berkas env chmod 600, di luar repo):
  SUPABASE_URL               mis. https://<ref>.supabase.co
  SUPABASE_SERVICE_ROLE_KEY  kunci service_role proyek aplikasi-santri
  GOWA_ENV_FILE              berkas gowa.env (APP_BASIC_AUTH) — bawaan
                             ~/workspace/gowa/gowa.env
  GOWA_BASE_URL              bawaan http://127.0.0.1:3200
  GOWA_DEVICE_ID             bawaan pondok
  JEDA_MIN_DETIK/JEDA_MAKS_DETIK  jeda acak antar kiriman (20-60)
  POLL_DETIK                 jeda polling saat antrean kosong (30)
  MAKS_PERCOBAAN             percobaan ulang gagal jaringan (5)

Log ringkas: tanpa isi pesan dan tanpa nomor penuh.
"""
import base64
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SERVICE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
GOWA_BASE = os.environ.get("GOWA_BASE_URL", "http://127.0.0.1:3200").rstrip("/")
GOWA_DEVICE = os.environ.get("GOWA_DEVICE_ID", "pondok")
JEDA_MIN = int(os.environ.get("JEDA_MIN_DETIK", "20"))
JEDA_MAKS = int(os.environ.get("JEDA_MAKS_DETIK", "60"))
POLL = int(os.environ.get("POLL_DETIK", "30"))
MAKS_PERCOBAAN = int(os.environ.get("MAKS_PERCOBAAN", "5"))


def log(pesan: str) -> None:
    print(f"[{datetime.now(timezone.utc).isoformat()}] {pesan}", flush=True)


def samarkan(nomor: str) -> str:
    return f"{nomor[:5]}***{nomor[-4:]}" if len(nomor) > 9 else "***"


def baca_auth_gowa() -> str:
    berkas = os.environ.get(
        "GOWA_ENV_FILE", os.path.expanduser("~/workspace/gowa/gowa.env")
    )
    with open(berkas, encoding="utf-8") as f:
        for baris in f:
            if baris.startswith("APP_BASIC_AUTH="):
                return baris.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("APP_BASIC_AUTH tidak ditemukan di berkas env GOWA")


# GOWA lokal: jangan lewat proxy egress VM.
PEMBUKA_LOKAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def minta_json(url, metode="GET", badan=None, header=None, lokal=False):
    data = json.dumps(badan).encode() if badan is not None else None
    req = urllib.request.Request(url, data=data, method=metode)
    req.add_header("Content-Type", "application/json")
    for k, v in (header or {}).items():
        req.add_header(k, v)
    pembuka = PEMBUKA_LOKAL if lokal else urllib.request.build_opener()
    with pembuka.open(req, timeout=30) as resp:
        teks = resp.read().decode()
        return resp.status, json.loads(teks) if teks else {}


def supabase(metode, jalur, badan=None):
    return minta_json(
        f"{SUPABASE_URL}/rest/v1/{jalur}",
        metode=metode,
        badan=badan,
        header={
            "apikey": SERVICE_KEY,
            "Authorization": f"Bearer {SERVICE_KEY}",
            "Prefer": "return=representation",
        },
    )


def gowa_tertaut(auth: str) -> bool:
    try:
        _, hasil = minta_json(
            f"{GOWA_BASE}/devices/{GOWA_DEVICE}/status",
            header={"Authorization": "Basic " + auth},
            lokal=True,
        )
        r = hasil.get("results") or {}
        return bool(r.get("is_connected") and r.get("is_logged_in"))
    except Exception as e:  # noqa: BLE001 - catat lalu tunggu
        log(f"GOWA tidak terjangkau: {type(e).__name__}")
        return False


def ambil_satu_antrean():
    jalur = (
        "antrean_whatsapp?status=eq.antre"
        f"&percobaan=lt.{MAKS_PERCOBAAN}"
        "&order=dibuat_pada.asc&limit=1"
        "&select=id,nomor_tujuan,isi,jenis,percobaan"
    )
    _, baris = supabase("GET", jalur)
    return baris[0] if baris else None


def perbarui(id_antrean: str, perubahan: dict) -> None:
    supabase("PATCH", f"antrean_whatsapp?id=eq.{id_antrean}", perubahan)


def kirim_satu(auth: str, antrean: dict) -> bool:
    """True bila terkirim; False bila gagal (sudah dicatat)."""
    try:
        status, hasil = minta_json(
            f"{GOWA_BASE}/send/message",
            metode="POST",
            badan={"phone": antrean["nomor_tujuan"], "message": antrean["isi"]},
            header={
                "Authorization": "Basic " + auth,
                "X-Device-Id": GOWA_DEVICE,
            },
            lokal=True,
        )
        if status >= 300 or str(hasil.get("code", "")).upper() not in (
            "SUCCESS",
            "OK",
            "",
        ):
            raise RuntimeError(f"GOWA menolak: HTTP {status} {hasil.get('message', '')}")
    except Exception as e:  # noqa: BLE001
        percobaan = antrean["percobaan"] + 1
        habis = percobaan >= MAKS_PERCOBAAN
        perbarui(
            antrean["id"],
            {
                "status": "gagal" if habis else "antre",
                "percobaan": percobaan,
                "error_terakhir": f"{type(e).__name__}: {e}"[:300],
            },
        )
        log(
            f"gagal kirim {antrean['jenis']} ke {samarkan(antrean['nomor_tujuan'])} "
            f"percobaan {percobaan}/{MAKS_PERCOBAAN}"
            + (" -> status gagal" if habis else " -> antre lagi")
        )
        return False

    perbarui(
        antrean["id"],
        {
            "status": "terkirim",
            "percobaan": antrean["percobaan"] + 1,
            "error_terakhir": None,
            "terkirim_pada": datetime.now(timezone.utc).isoformat(),
        },
    )
    log(
        f"terkirim {antrean['jenis']} ke {samarkan(antrean['nomor_tujuan'])}"
    )
    return True


def main() -> int:
    auth = base64.b64encode(baca_auth_gowa().encode()).decode()
    log("worker antrean WhatsApp mulai")
    while True:
        try:
            antrean = ambil_satu_antrean()
        except Exception as e:  # noqa: BLE001
            log(f"gagal membaca antrean Supabase: {type(e).__name__}: {e}")
            time.sleep(POLL)
            continue
        if not antrean:
            time.sleep(POLL)
            continue
        if not gowa_tertaut(auth):
            log("GOWA belum tertaut; antrean ditahan, coba lagi nanti")
            time.sleep(POLL)
            continue
        kirim_satu(auth, antrean)
        # Jeda acak antar kiriman untuk mengurangi risiko pembatasan.
        time.sleep(random.randint(JEDA_MIN, JEDA_MAKS))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
