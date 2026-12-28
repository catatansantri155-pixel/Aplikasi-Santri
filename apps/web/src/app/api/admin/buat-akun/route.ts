/**
 * POST /api/admin/buat-akun — pembuatan akun pengguna oleh ADMIN
 * (keputusan user 4 Nov 2026: staf dibuatkan admin; wali juga dapat
 * dibuatkan dari sini bila perlu).
 *
 * Alur keamanan:
 * 1. Kunci layanan (SUPABASE_SERVICE_ROLE_KEY) hanya dibaca dari env
 *    SERVER — tidak pernah NEXT_PUBLIC_, tidak pernah masuk kode.
 *    Bila belum dipasang → 501 {error:"belum dikonfigurasi"} dan UI
 *    menampilkan langkah aktivasi manual untuk pemilik.
 * 2. Pemanggil diverifikasi dari token Bearer sesi (klien anon +
 *    auth.getUser), lalu baris profiles pemanggil dibaca dengan
 *    klien layanan dan perannya WAJIB 'admin' (selain itu 403).
 * 3. Kata sandi sementara dibuat kuat di server (acak kriptografis),
 *    akun dibuat dengan email_confirm:true, lalu profiles disisipkan.
 *    Bila sisipan profil gagal, akun auth DIHAPUS lagi (rollback)
 *    agar tidak ada akun yatim tanpa profil/peran.
 * 4. Kata sandi sementara dikembalikan pada respons sukses, dan —
 *    atas perintah user 21 Nov 2026 — juga DICATAT ke tabel
 *    arsip_kredensial (migrasi 20261121150200) dengan klien layanan,
 *    agar tidak hilang bila admin lupa / keluar halaman sebelum
 *    menyerahkannya. Arsip hanya dapat dibaca admin (RLS). Pencatatan
 *    arsip TIDAK BOLEH menggagalkan pembuatan akun: bila sisipan
 *    arsip gagal (mis. migrasi belum dijalankan), akun tetap terbuat
 *    dan respons membawa arsipTercatat:false agar UI memperingatkan
 *    admin untuk menyalin kredensial saat itu juga.
 */
import { type NextRequest } from "next/server";
import { bacaObjekJson, jsonPrivat } from "@/lib/server/permintaan-json";
import { createClient } from "@supabase/supabase-js";
import { opsiTransportSupabase, sesiDitolak } from "@/lib/jaringan";

const PERAN_BOLEH_DIBUAT = [
  "pengajar_hifzh",
  "pengajar_diniyyah",
  "pengajar_ekstrakurikuler",
  "musyrif",
  "wali",
] as const;

type PeranBolehDibuat = (typeof PERAN_BOLEH_DIBUAT)[number];

/** Kata sandi sementara kuat: 18 karakter acak, semua kelas karakter. */
function buatKataSandiSementara(): string {
  const hurufKecil = "abcdefghjkmnpqrstuvwxyz";
  const hurufBesar = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const angka = "23456789";
  const simbol = "!@#$%^&*-_";
  const semua = hurufKecil + hurufBesar + angka + simbol;
  const acak = new Uint32Array(18);
  crypto.getRandomValues(acak);
  const pilih = (himpunan: string, i: number) =>
    himpunan[acak[i] % himpunan.length];
  const chars = [
    pilih(hurufBesar, 0),
    pilih(hurufKecil, 1),
    pilih(angka, 2),
    pilih(simbol, 3),
    ...Array.from({ length: 14 }, (_, k) => pilih(semua, k + 4)),
  ];
  // Acak urutan agar empat karakter pertama tidak berpola tetap.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = acak[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunciAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const kunciLayanan = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !kunciLayanan) {
    return jsonPrivat(
      {
        error: "belum dikonfigurasi",
        pesan:
          "Kunci layanan Supabase (SUPABASE_SERVICE_ROLE_KEY) belum dipasang di server.",
      },
      501,
    );
  }
  if (!kunciAnon) {
    return jsonPrivat(
      { error: "konfigurasi tidak lengkap" },
      500,
    );
  }

  try {
    // 1) Verifikasi pemanggil dari token sesi.
    const otorisasi = request.headers.get("authorization") ?? "";
    const token = /^Bearer[ \t]+([^\s,]+)$/i.exec(otorisasi)?.[1];
    if (!token) {
      return jsonPrivat(
        { error: "Token sesi tidak ditemukan. Masuk kembali, lalu coba lagi." },
        401,
      );
    }
    const klienAnon = createClient(url, kunciAnon, {
      ...opsiTransportSupabase(),
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user: pemanggil },
      error: galatPemanggil,
    } = await klienAnon.auth.getUser(token);
    if (galatPemanggil || !pemanggil) {
      return jsonPrivat(
        { error: sesiDitolak(galatPemanggil) ? "Sesi tidak valid atau sudah berakhir." : "Layanan autentikasi belum merespons. Coba lagi." },
        sesiDitolak(galatPemanggil) ? 401 : 503,
      );
    }

    // 2) Peran pemanggil wajib admin (dibaca dengan klien layanan).
    const klienLayanan = createClient(url, kunciLayanan, {
      ...opsiTransportSupabase(),
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: profilPemanggil, error: galatProfil } = await klienLayanan
      .from("profiles")
      .select("peran")
      .eq("id", pemanggil.id)
      .maybeSingle();
    if (galatProfil) {
      return jsonPrivat(
        { error: "Gagal memeriksa peran pemanggil." },
        500,
      );
    }
    if (!profilPemanggil || profilPemanggil.peran !== "admin") {
      return jsonPrivat(
        { error: "Hanya Admin Utama yang dapat membuat akun." },
        403,
      );
    }

    // 3) Validasi isi permintaan.
    let isi: Record<string, unknown>;
    try {
      isi = await bacaObjekJson(request, 8192);
    } catch {
      return jsonPrivat(
        { error: "Isi permintaan tidak valid." },
        400,
      );
    }
    const nama = typeof isi.nama === "string" ? isi.nama.trim() : "";
    const email = typeof isi.email === "string" ? isi.email.trim() : "";
    const peran = isi.peran as PeranBolehDibuat;
    if (nama.length === 0 || nama.length > 200) {
      return jsonPrivat(
        { error: "Nama pemilik akun wajib diisi (maksimal 200 karakter)." },
        400,
      );
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonPrivat(
        { error: "Alamat surel tidak valid." },
        400,
      );
    }
    if (!PERAN_BOLEH_DIBUAT.includes(peran)) {
      return jsonPrivat(
        {
          error:
            "Peran tidak dikenal. Peran yang dapat dibuat: pengajar hifzh, pengajar diniyyah, pengajar ekstrakurikuler, musyrif, atau wali.",
        },
        400,
      );
    }

    // 4) Buat akun auth + profil; rollback akun bila profil gagal.
    const kataSandiSementara = buatKataSandiSementara();
    const { data: dibuat, error: galatBuat } =
      await klienLayanan.auth.admin.createUser({
        email,
        password: kataSandiSementara,
        email_confirm: true,
        user_metadata: { nama },
        app_metadata: { profil_dikelola_admin: true },
      });
    if (galatBuat || !dibuat?.user) {
      return jsonPrivat(
        {
          error: galatBuat?.message?.includes("already")
            ? "Surel ini sudah terdaftar sebagai akun."
            : "Pembuatan akun belum terkonfirmasi. Periksa status akun sebelum mencoba lagi.",
        },
        galatBuat?.status && galatBuat.status >= 400 && galatBuat.status < 500 ? 400 : 503,
      );
    }
    const { error: galatSisip } = await klienLayanan
      .from("profiles")
      .insert({ id: dibuat.user.id, nama, peran });
    if (galatSisip) {
      let dibatalkan = false;
      try {
        const { error } = await klienLayanan.auth.admin.deleteUser(dibuat.user.id);
        dibatalkan = !error;
      } catch {
        // Jangan mengklaim rollback berhasil bila layanan tidak merespons.
      }
      return jsonPrivat(
        {
          error: dibatalkan
            ? "Akun dibuat tetapi profil gagal disimpan, jadi akun dibatalkan. Coba lagi; bila berulang, hubungi pengelola teknis."
            : "Profil gagal disimpan dan pembatalan akun belum terkonfirmasi. Hubungi pengelola teknis sebelum mencoba lagi.",
        },
        500,
      );
    }

    // 5) Catat kredensial awal ke arsip (khusus admin, RLS). Kegagalan
    //    pencatatan TIDAK membatalkan akun — admin cukup diberi tahu
    //    lewat arsipTercatat:false pada respons sukses.
    let arsipTercatat = true;
    try {
      const { error: galatArsip } = await klienLayanan
        .from("arsip_kredensial")
        .insert({
          profile_id: dibuat.user.id,
          nama,
          email,
          sandi: kataSandiSementara,
          peran,
        });
      arsipTercatat = !galatArsip;
    } catch {
      arsipTercatat = false;
    }

    return jsonPrivat(
      { email, kataSandiSementara, arsipTercatat },
      201,
    );
  } catch {
    return jsonPrivat(
      { error: "Layanan akun belum merespons. Periksa status akun sebelum mencoba lagi." },
      503,
    );
  }
}
