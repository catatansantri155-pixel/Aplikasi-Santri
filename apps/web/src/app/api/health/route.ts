/** Liveness web saja: tidak mengecek database, Auth, atau menyentuh data akun.
 * Endpoint untuk pemantauan uptime yang ringan dan tanpa kredensial. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { status: "ok", service: "web", scope: "liveness-only" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
