/** Jaringan lambat tidak boleh membuat UI terus menunggu. Tidak mengulang
 * mutasi: request yang terputus boleh saja sudah berhasil di server. */
export const PESAN_GALAT_SESI = "Koneksi ke layanan akun terganggu. Periksa internet lalu coba lagi.";

export async function denganBatasWaktu<T>(
  pekerjaan: PromiseLike<T>,
  ms: number,
  pesan = "Layanan terlalu lama merespons. Coba lagi.",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(pekerjaan),
      new Promise<never>((_, tolak) => {
        timer = setTimeout(() => tolak(new Error(pesan)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Gabungkan pembatalan pemanggil dan timeout. Browser baru mendukung
 * signal yang tetap berlaku ketika membaca body setelah header diterima. */
export function fetchTerbatas(
  input: RequestInfo | URL,
  init?: RequestInit,
  ms = 25_000,
  kirim: typeof fetch = fetch,
): Promise<Response> {
  const asal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  if (typeof AbortSignal.timeout === "function" && typeof AbortSignal.any === "function") {
    const waktu = AbortSignal.timeout(ms);
    const signal = asal ? AbortSignal.any([asal, waktu]) : waktu;
    return kirim(input, { ...init, signal });
  }
  // Browser lebih lama: batas sampai header; hormati pembatalan pemanggil.
  const kontrol = new AbortController();
  const batal = () => kontrol.abort(asal?.reason);
  if (asal?.aborted) batal();
  else asal?.addEventListener("abort", batal, { once: true });
  const timer = setTimeout(() => kontrol.abort(), ms);
  return kirim(input, { ...init, signal: kontrol.signal }).finally(() => {
    clearTimeout(timer);
    asal?.removeEventListener("abort", batal);
  });
}

/** Transport bersama browser/server. Timeout per permintaan, bukan janji
 * bahwa mutasi di server telah dibatalkan. Tidak menambahkan retry mutasi. */
export function batasWaktuSupabase(input: RequestInfo | URL): number {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  return url.includes("/storage/v1/") ? 60_000 : url.includes("/auth/v1/") ? 12_000 : 25_000;
}

export function opsiTransportSupabase() {
  return {
    db: { timeout: 25_000, retry: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetchTerbatas(input, init, batasWaktuSupabase(input)),
    },
  };
}

/** Layanan yang terputus tidak sama dengan kredensial yang ditolak. */
export function sesiDitolak(error: { name?: string; status?: number } | null | undefined): boolean {
  return !error || error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403;
}
