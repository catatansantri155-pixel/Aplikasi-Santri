import type { NextRequest, NextResponse } from "next/server";
import type { buatKlienServer } from "@/lib/supabase/server";

type Klien = Awaited<ReturnType<typeof buatKlienServer>>;
const NAMA_COOKIE = "santri-pemulihan-v1";
const PATH = "/api/auth/pemulihan";

/** session_id tetap sama selama refresh token; sub mengikat akun yang tepat.
 *  Claims diverifikasi oleh Supabase, bukan sekadar decode cookie/JWT lokal. */
export async function identitasSesi(db: Klien, accessToken?: string) {
  const { data, error } = await db.auth.getClaims(accessToken);
  if (error && (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500))
    throw new Error("Layanan autentikasi belum tersedia.");
  const sub = data?.claims.sub;
  const session = data?.claims.session_id;
  if (error || typeof sub !== "string" || typeof session !== "string" || !sub || !session)
    return null;
  return `${sub}:${session}`;
}
function opsiCookie(request: NextRequest) {
  return {
    path: PATH,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: new URL(request.url).protocol === "https:",
  };
}
export function tandaiPemulihan(response: NextResponse, request: NextRequest, identitas: string) {
  response.cookies.set(NAMA_COOKIE, identitas, { ...opsiCookie(request), maxAge: 15 * 60 });
  return response;
}
export function hapusPemulihan(response: NextResponse, request: NextRequest) {
  response.cookies.set(NAMA_COOKIE, "", { ...opsiCookie(request), maxAge: 0, expires: new Date(0) });
  return response;
}
export async function sesiPemulihanValid(request: NextRequest, db: Klien) {
  const penanda = request.cookies.get(NAMA_COOKIE)?.value;
  return Boolean(penanda && penanda === await identitasSesi(db));
}
