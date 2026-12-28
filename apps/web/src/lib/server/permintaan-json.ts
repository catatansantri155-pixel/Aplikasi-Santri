// Batasi byte aktual, bukan sekadar Content-Length yang dikirim klien.
import { NextResponse } from "next/server";
import { logStatusApi } from "./log-operasional";

export async function bacaObjekJson(
  request: Request,
  batas: number,
): Promise<Record<string, unknown>> {
  const ukuran = request.headers.get("content-length");
  if (ukuran !== null && (!/^\d+$/.test(ukuran) || Number(ukuran) > batas))
    throw new Error("Ukuran permintaan tidak valid");
  if (!request.body) throw new Error("Body kosong");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let jumlah = 0;
  let teks = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      jumlah += value.byteLength;
      if (jumlah > batas) {
        // Jangan menunggu pengirim yang mungkin masih mengirim body.
        void reader.cancel().catch(() => {});
        throw new Error("Body terlalu besar");
      }
      teks += decoder.decode(value, { stream: true });
    }
    teks += decoder.decode();
    const body: unknown = JSON.parse(teks);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error("Body bukan objek");
    return body as Record<string, unknown>;
  } finally {
    reader.releaseLock();
  }
}

export function jsonPrivat(body: object, status: number) {
  logStatusApi(status);
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Next dapat memakai hostname internal (mis. localhost) pada request.url.
 * Pakai Host permintaan HTTP, bukan X-Forwarded-Host yang tidak dipercaya.
 * Browser lintas origin tidak dapat mengubah Host target lewat fetch. */
export function originPermintaan(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  if (!host || /[\s/\\@?#]/.test(host)) return url.origin;
  try {
    const publik = new URL(`${url.protocol}//${host}`);
    if (!publik.username && !publik.password && publik.pathname === "/" && !publik.search && !publik.hash)
      return publik.origin;
  } catch { /* Host yang tidak valid tidak digunakan. */ }
  return url.origin;
}
