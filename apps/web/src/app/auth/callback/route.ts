/** Callback PKCE lama: pulihkan hanya lewat pertukaran kode recovery yang sah.
 * Template TokenHash melalui /konfirmasi-email disarankan untuk lintas perangkat. */
import { NextResponse, type NextRequest } from "next/server";
import { buatKlienServer } from "@/lib/supabase/server";
import { originPermintaan } from "@/lib/server/permintaan-json";
import { hapusPemulihan, identitasSesi, tandaiPemulihan } from "@/lib/server/pemulihan";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = originPermintaan(request);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const tujuan = next === "/login" || next === "/atur-sandi" ? next : "/";
  const redirect = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  const gagal = () => hapusPemulihan(redirect(
    tujuan === "/atur-sandi"
      ? "/atur-sandi?auth=tautan-tidak-valid"
      : "/login?auth=tautan-tidak-valid",
  ), request);
  if (!code) return gagal();
  try {
    const supabase = await buatKlienServer();
    // auth-js modern menyimpan verifier per flow. Teruskan ID yang dikirim
    // Supabase; URL tanpa ID tetap memakai jalur legacy yang didukung SDK.
    const flowId = searchParams.get("sb_flow_id");
    const { data, error } = await supabase.auth.exchangeCodeForSession(
      code, flowId === null ? undefined : { flowId },
    );
    if (error || !data.session) return gagal();
    if ("redirectType" in data && data.redirectType === "recovery") {
      const identitas = await identitasSesi(supabase, data.session.access_token);
      if (!identitas) return gagal();
      return tandaiPemulihan(redirect("/atur-sandi"), request, identitas);
    }
    if (tujuan === "/atur-sandi") return gagal();
    return hapusPemulihan(redirect(tujuan), request);
  } catch {
    return gagal();
  }
}
