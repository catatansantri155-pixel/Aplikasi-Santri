/** Pesan tidak mengungkapkan keberadaan akun maupun detail layanan. */
export function galatPermintaanPemulihan(error: {
  message?: string;
  code?: string;
  status?: number;
} | null): string | null {
  if (!error) return null;
  const pesan = error.message ?? "";
  if (
    error.status === 429 ||
    ["over_email_send_rate_limit", "over_request_rate_limit"].includes(error.code ?? "") ||
    /rate limit|too many/i.test(pesan)
  ) return "Terlalu banyak permintaan. Tunggu beberapa saat, lalu coba lagi.";
  // Respons untuk surel yang tidak terdaftar tetap sama seperti permintaan normal.
  if (["user_not_found", "email_not_found"].includes(error.code ?? "") ||
      /user not found|email not found/i.test(pesan)) return null;
  return "Permintaan tautan belum berhasil diproses. Coba lagi beberapa saat lagi. Bila masalah berlanjut, hubungi admin pondok.";
}
