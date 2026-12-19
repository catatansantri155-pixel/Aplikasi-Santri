import type { NextRequest } from "next/server";
import { buatKlienServer } from "@/lib/supabase/server";
import { bacaObjekJson, jsonPrivat, originPermintaan } from "@/lib/server/permintaan-json";
import { hapusPemulihan, sesiPemulihanValid } from "@/lib/server/pemulihan";

const sesiTidakValid = (request: NextRequest) =>
  hapusPemulihan(jsonPrivat({ error: "Tautan pemulihan tidak valid atau sudah kedaluwarsa." }, 401), request);
const layananGalat = () =>
  jsonPrivat({ error: "Layanan pemulihan belum tersedia. Coba lagi beberapa saat lagi." }, 503);

export async function GET(request: NextRequest) {
  try {
    const db = await buatKlienServer();
    if (!await sesiPemulihanValid(request, db)) return sesiTidakValid(request);
    return jsonPrivat({ siap: true }, 200);
  } catch {
    return layananGalat();
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== originPermintaan(request))
    return jsonPrivat({ error: "Permintaan tidak diizinkan." }, 403);
  let body: Record<string, unknown>;
  try {
    body = await bacaObjekJson(request, 4096);
  } catch {
    return jsonPrivat({ error: "Permintaan tidak valid." }, 400);
  }
  if (typeof body.password !== "string" || body.password.length < 10)
    return jsonPrivat({ error: "Kata sandi baru minimal 10 karakter." }, 400);
  try {
    const db = await buatKlienServer();
    if (!await sesiPemulihanValid(request, db)) return sesiTidakValid(request);
    const { error } = await db.auth.updateUser({ password: body.password });
    if (error) {
      if (error.code === "same_password" || /different from the old|same as/i.test(error.message))
        return jsonPrivat({ error: "Kata sandi baru harus berbeda dari kata sandi lama." }, 400);
      if (error.code === "weak_password")
        return jsonPrivat({ error: "Kata sandi baru terlalu lemah. Gunakan kombinasi yang lebih kuat." }, 400);
      if (error.status === 401 || error.code === "session_not_found" || error.code === "session_expired")
        return sesiTidakValid(request);
      if (error.status === 429)
        return jsonPrivat({ error: "Terlalu banyak percobaan. Tunggu beberapa saat, lalu coba lagi." }, 429);
      return layananGalat();
    }
    // Kata sandi sudah tersimpan; kegagalan keluar tidak mengulang perubahan.
    await db.auth.signOut({ scope: "local" }).catch(() => {});
    return hapusPemulihan(jsonPrivat({ berhasil: true }, 200), request);
  } catch {
    return layananGalat();
  }
}
