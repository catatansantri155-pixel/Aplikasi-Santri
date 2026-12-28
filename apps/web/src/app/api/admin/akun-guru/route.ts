/**
 * /api/admin/akun-guru — daftar akun guru + reset kata sandi oleh
 * ADMIN (perintah user 20 Des 2026: unduh CSV/PDF email + sandi
 * guru agar admin tidak memberi satu-satu manual).
 *
 * Keamanan sama seperti buat-akun: kunci layanan hanya di env
 * server, pemanggil diverifikasi token sesi dan perannya WAJIB
 * admin. Kata sandi yang dikembalikan hanya catatan arsip
 * (sandi awal saat akun dibuat admin / terakhir direset admin di
 * tabel arsip_kredensial, RLS admin); sandi tersimpan teracak di
 * auth tidak pernah bisa dibaca kembali. Guru tanpa catatan
 * arsip dikembalikan dengan sandi null (penanda perlu reset).
 */
import { type NextRequest } from "next/server";
import { bacaObjekJson, jsonPrivat } from "@/lib/server/permintaan-json";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { opsiTransportSupabase, sesiDitolak } from "@/lib/jaringan";

const PERAN_GURU = [
  "pengajar_hifzh",
  "pengajar_diniyyah",
  "pengajar_ekstrakurikuler",
  "musyrif",
] as const;

function buatKataSandi(): string {
  const kecil = "abcdefghjkmnpqrstuvwxyz";
  const besar = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const angka = "23456789";
  const simbol = "!@#$%^&*-_";
  const semua = kecil + besar + angka + simbol;
  const acak = new Uint32Array(18);
  crypto.getRandomValues(acak);
  const pilih = (h: string, i: number) => h[acak[i] % h.length];
  const chars = [
    pilih(besar, 0), pilih(kecil, 1), pilih(angka, 2), pilih(simbol, 3),
    ...Array.from({ length: 14 }, (_, k) => pilih(semua, k + 4)),
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = acak[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

type HasilVerifikasi =
  | { ok: true; layanan: SupabaseClient }
  | { ok: false; respons: Response };

async function verifikasiAdmin(request: NextRequest): Promise<HasilVerifikasi> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunciAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const kunciLayanan = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !kunciLayanan) {
    return { ok: false, respons: jsonPrivat({ error: "belum dikonfigurasi", pesan: "Kunci layanan Supabase belum dipasang di server." }, 501) };
  }
  if (!kunciAnon) {
    return { ok: false, respons: jsonPrivat({ error: "konfigurasi tidak lengkap" }, 500) };
  }
  const token = /^Bearer[ \t]+([^\s,]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) {
    return { ok: false, respons: jsonPrivat({ error: "Token sesi tidak ditemukan. Masuk kembali, lalu coba lagi." }, 401) };
  }
  const anon = createClient(url, kunciAnon, { ...opsiTransportSupabase(), auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error } = await anon.auth.getUser(token);
  if (error || !user) {
    return { ok: false, respons: jsonPrivat({ error: sesiDitolak(error) ? "Sesi tidak valid atau sudah berakhir." : "Layanan autentikasi belum merespons. Coba lagi." }, sesiDitolak(error) ? 401 : 503) };
  }
  const layanan = createClient(url, kunciLayanan, { ...opsiTransportSupabase(), auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profil, error: galatProfil } = await layanan
    .from("profiles").select("peran").eq("id", user.id).maybeSingle();
  if (galatProfil) {
    return { ok: false, respons: jsonPrivat({ error: "Gagal memeriksa peran pemanggil." }, 500) };
  }
  if (!profil || profil.peran !== "admin") {
    return { ok: false, respons: jsonPrivat({ error: "Hanya Admin Utama yang dapat mengunduh akun guru." }, 403) };
  }
  return { ok: true, layanan };
}

export async function GET(request: NextRequest) {
  try {
    const v = await verifikasiAdmin(request);
    if (!v.ok) return v.respons;
    const layanan = v.layanan;
    const { data: profiles, error: galatProfil } = await layanan
      .from("profiles").select("id, nama, peran")
      .in("peran", [...PERAN_GURU]).order("nama", { ascending: true });
    if (galatProfil) return jsonPrivat({ error: "Gagal membaca daftar guru." }, 500);

    // Email hanya ada di auth.users; ambil semua halaman.
    const emailDariId = new Map<string, string>();
    for (let halaman = 1; halaman <= 20; halaman++) {
      const { data, error } = await layanan.auth.admin.listUsers({ page: halaman, perPage: 200 });
      if (error) return jsonPrivat({ error: "Gagal membaca daftar akun." }, 500);
      for (const u of data.users) if (u.email) emailDariId.set(u.id, u.email);
      if (data.users.length < 200) break;
    }

    // Catatan sandi terbaru per profil (tabel mungkin belum ada di
    // lingkungan lama; UI tetap aman dengan sandi null).
    const sandiDariId = new Map<string, string>();
    const { data: arsip } = await layanan
      .from("arsip_kredensial").select("profile_id, sandi, created_at")
      .order("created_at", { ascending: false });
    for (const a of arsip ?? []) {
      if (a.profile_id && !sandiDariId.has(a.profile_id)) sandiDariId.set(a.profile_id, a.sandi);
    }

    return jsonPrivat({
      guru: (profiles ?? []).map((p) => ({
        id: p.id,
        nama: p.nama,
        peran: p.peran,
        email: emailDariId.get(p.id) ?? "",
        sandi: sandiDariId.get(p.id) ?? null,
      })),
    }, 200);
  } catch {
    return jsonPrivat({ error: "Layanan akun belum merespons. Coba lagi beberapa saat lagi." }, 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const v = await verifikasiAdmin(request);
    if (!v.ok) return v.respons;
    const layanan = v.layanan;
    let isi: Record<string, unknown>;
    try {
      isi = await bacaObjekJson(request, 8192);
    } catch {
      return jsonPrivat({ error: "Isi permintaan tidak valid." }, 400);
    }
    const profileId = typeof isi.profileId === "string" ? isi.profileId : "";
    if (!profileId) return jsonPrivat({ error: "Akun guru wajib dipilih." }, 400);
    const { data: profil } = await layanan
      .from("profiles").select("id, nama, peran").eq("id", profileId).maybeSingle();
    if (!profil || !(PERAN_GURU as readonly string[]).includes(profil.peran)) {
      return jsonPrivat({ error: "Akun itu bukan akun guru." }, 400);
    }
    const { data: akun } = await layanan.auth.admin.getUserById(profileId);
    const email = akun?.user?.email ?? "";
    const kataSandiBaru = buatKataSandi();
    const { error: galatReset } = await layanan.auth.admin.updateUserById(profileId, {
      password: kataSandiBaru,
    });
    if (galatReset) return jsonPrivat({ error: "Hasil reset belum terkonfirmasi. Periksa status akun sebelum mengulang." }, 503);
    // Catat ke arsip (ganti catatan lama) agar masuk lembar unduhan.
    let arsipTercatat = true;
    try {
      await layanan.from("arsip_kredensial").delete().eq("profile_id", profileId);
      const { error } = await layanan.from("arsip_kredensial").insert({
        profile_id: profileId, nama: profil.nama, email,
        sandi: kataSandiBaru, peran: profil.peran,
      });
      arsipTercatat = !error;
    } catch {
      arsipTercatat = false;
    }
    return jsonPrivat({ email, kataSandiBaru, arsipTercatat }, 200);
  } catch {
    return jsonPrivat({ error: "Layanan akun belum merespons. Periksa status akun sebelum mencoba lagi." }, 503);
  }
}
