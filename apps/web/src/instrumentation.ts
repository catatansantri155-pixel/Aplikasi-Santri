import type { Instrumentation } from "next";
import { logGalatServer } from "./lib/server/log-operasional";

/** Hook server Next. Hanya kategori tetap, bukan error/request yang dapat
 * memuat data pribadi atau token. Log bawaan platform dikelola terpisah. */
export const onRequestError: Instrumentation.onRequestError = (_error, _request, context) => {
  logGalatServer(context.routeType);
};
