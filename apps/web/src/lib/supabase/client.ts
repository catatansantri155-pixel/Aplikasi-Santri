import { createBrowserClient } from "@supabase/ssr";
import { fetchTerbatas } from "@/lib/jaringan";

/**
 * Klien Supabase untuk komponen browser (Client Components).
 * Memakai kunci anon; semua akses data tetap dibatasi RLS di database.
 */
export function buatKlienBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Gunakan retry eksplisit di layar, bukan antrian retry diam-diam.
      db: { timeout: 25_000, retry: false },
      global: {
        fetch: (input, init) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
          const batas = url.includes("/storage/v1/") ? 60_000 : url.includes("/auth/v1/") ? 12_000 : 25_000;
          return fetchTerbatas(input, init, batas);
        },
      },
    },
  );
}
