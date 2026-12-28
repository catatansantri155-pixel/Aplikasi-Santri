/** Event minimal untuk operator. Jangan menambahkan URL, query, header,
 * token, nama, isi formulir, stack, atau pesan exception ke log ini. */
export function logGalatServer(jenis: "render" | "route" | "action" | "proxy" | "unknown") {
  const jenisAman = ["render", "route", "action", "proxy"].includes(jenis) ? jenis : "unknown";
  console.error(JSON.stringify({ event: "santri.server_error", kind: jenisAman }));
}

export function logStatusApi(status: number) {
  const statusAman = Number.isInteger(status) && status >= 500 && status <= 599;
  if (statusAman) console.warn(JSON.stringify({ event: "santri.api_unavailable", status }));
}
