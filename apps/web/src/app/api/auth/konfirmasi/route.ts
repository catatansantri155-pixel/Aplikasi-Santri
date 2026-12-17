import { type NextRequest } from "next/server";
import { bacaObjekJson, jsonPrivat } from "@/lib/server/permintaan-json";
import { buatKlienServer } from "@/lib/supabase/server";
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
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
    const { error } = await db.auth.verifyOtp({ token_hash, type });
    if (error)
      return jsonPrivat(
        {
          error:
            "Tautan sudah kedaluwarsa atau pernah digunakan. Minta tautan baru.",
        },
        400,
      );
    return jsonPrivat(
      {
        tujuan:
          type === "recovery" ? "/atur-sandi" : "/login?email=terkonfirmasi",
      },
      200,
    );
  } catch {
    return jsonPrivat(
      { error: "Konfirmasi belum berhasil. Periksa koneksi dan coba lagi." },
      503,
    );
  }
}
