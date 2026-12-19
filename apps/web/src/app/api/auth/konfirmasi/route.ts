import { type NextRequest } from "next/server";
import { bacaObjekJson, jsonPrivat, originPermintaan } from "@/lib/server/permintaan-json";
import { buatKlienServer } from "@/lib/supabase/server";
import { hapusPemulihan, identitasSesi, tandaiPemulihan } from "@/lib/server/pemulihan";
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== originPermintaan(request))
    return jsonPrivat(
      { error: "Permintaan tidak diizinkan." },
      403,
    );
  let body: Record<string, unknown>;
  try {
    body = await bacaObjekJson(request, 4096);
  } catch {
    return jsonPrivat({ error: "Tautan tidak valid." }, 400);
  }
  const { token_hash, type } = body;
  if (
    typeof token_hash !== "string" ||
    !token_hash ||
    token_hash.length > 1024 ||
    (type !== "email" && type !== "signup" && type !== "recovery")
  )
    return jsonPrivat({ error: "Tautan tidak valid." }, 400);
  try {
    const db = await buatKlienServer();
    const { data, error } = await db.auth.verifyOtp({ token_hash, type });
    if (error && (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500))
      return jsonPrivat({ error: "Konfirmasi belum berhasil. Periksa koneksi dan coba lagi." }, 503);
    if (error)
      return jsonPrivat(
        {
          error:
            "Tautan sudah kedaluwarsa atau pernah digunakan. Minta tautan baru.",
        },
        400,
      );
    if (type === "recovery") {
      const identitas = data.session && await identitasSesi(db, data.session.access_token);
      if (!identitas) return jsonPrivat({ error: "Sesi pemulihan belum dapat dibuat. Minta tautan baru." }, 400);
      return tandaiPemulihan(jsonPrivat({ tujuan: "/atur-sandi" }, 200), request, identitas);
    }
    return hapusPemulihan(jsonPrivat({ tujuan: "/login?email=terkonfirmasi" }, 200), request);
  } catch {
    return jsonPrivat(
      { error: "Konfirmasi belum berhasil. Periksa koneksi dan coba lagi." },
      503,
    );
  }
}
