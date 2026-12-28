"use client";

/** Root layout recovery when even the application shell cannot render. */
export default function GalatAplikasi({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ margin: 0, background: "#f3f7f7", color: "#173d3b", font: "16px/1.6 system-ui" }}>
        <main style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: 16 }}>
          <section role="alert" style={{ maxWidth: 400, padding: 24, border: "1px solid #d9e8e5", borderRadius: 20, background: "white" }}>
            <h1 style={{ fontSize: 22 }}>Aplikasi belum bisa dibuka</h1>
            <p>Periksa sambungan internet lalu coba lagi. Data yang telah tersimpan tetap berada di server.</p>
            <button type="button" onClick={reset} style={{ font: "inherit", minHeight: 44, padding: "8px 16px", borderRadius: 12, background: "#155c5b", color: "white", border: 0 }}>Coba lagi</button>{" "}
            <button type="button" onClick={() => window.location.reload()} style={{ font: "inherit", minHeight: 44, padding: "8px 12px", borderRadius: 12, background: "white", color: "#155c5b", border: "1px solid #155c5b" }}>Muat ulang</button>
          </section>
        </main>
      </body>
    </html>
  );
}
