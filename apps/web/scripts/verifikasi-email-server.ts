import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/auth/konfirmasi/route";
import { GET as periksa, POST as simpan } from "../src/app/api/auth/pemulihan/route";
import { GET as callback } from "../src/app/auth/callback/route";
import { galatPermintaanPemulihan } from "../src/lib/pemulihan";
import { originPermintaan } from "../src/lib/server/permintaan-json";
async function main() {
  assert.equal(originPermintaan(new Request("http://localhost:3150/api", { headers: { host: "127.0.0.1:3150", "x-forwarded-host": "evil.test" } })), "http://127.0.0.1:3150");
  assert.equal(originPermintaan(new Request("https://pondok.test/api", { headers: { host: "evil.test/path" } })), "https://pondok.test");
  let calls = 0, updates = 0, signouts = 0;
  let sesi = "sesi-pemulihan", akun = "akun-wali";
  let galatSandi: any = null;
  let jenisRedirect = "recovery";
  let flowId: string | undefined;
  const session = { access_token: "mock-token" };
  const used = new Set<string>();
  (globalThis as any).__emailServer = {
    auth: {
      verifyOtp: async ({ token_hash }: any) => {
        calls++;
        const invalid = used.has(token_hash) || token_hash === "expired";
        used.add(token_hash);
        return { data: { session: invalid ? null : session }, error: invalid ? { message: "invalid" } : null };
      },
      getClaims: async () => ({ data: { claims: { sub: akun, session_id: sesi } }, error: null }),
      exchangeCodeForSession: async (code: string, option: any) => {
        flowId = option?.flowId;
        return code === "valid"
          ? { data: { session, redirectType: jenisRedirect }, error: null }
          : { data: { session: null }, error: { message: "expired" } };
      },
      updateUser: async ({ password }: any) => {
        assert.ok(password.length >= 10);
        updates++;
        return { error: galatSandi };
      },
      signOut: async ({ scope }: any) => {
        assert.equal(scope, "local"); signouts++;
        return { error: null };
      },
    },
  };
  const request = (body: unknown, origin = "https://pondok.test") =>
    new NextRequest("https://pondok.test/api/auth/konfirmasi", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify(body),
    });
  assert.equal(
    (
      await POST(
        request({ token_hash: "x", type: "email" }, "https://evil.test"),
      )
    ).status,
    403,
  );
  assert.equal(calls, 0);
  assert.equal(
    (await POST(request({ token_hash: "x", type: "invite" }))).status,
    400,
  );
  assert.equal(calls, 0);
  assert.equal(
    (await POST(request({ token_hash: "x".repeat(5000), type: "email" })))
      .status,
    400,
  );
  assert.equal(calls, 0);
  const invalid = await POST(request(null));
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get("Cache-Control"), "no-store");
  assert.equal(calls, 0);
  const recovery = await POST(
    request({
      token_hash: "recovery-1",
      type: "recovery",
      next: "https://evil.test",
    }),
  );
  assert.equal(recovery.status, 200);
  assert.equal((await recovery.json()).tujuan, "/atur-sandi");
  assert.equal(
    (await POST(request({ token_hash: "recovery-1", type: "recovery" })))
      .status,
    400,
  );
  const signup = await POST(
    request({ token_hash: "new-account", type: "email" }),
  );
  assert.equal((await signup.json()).tujuan, "/login?email=terkonfirmasi");
  assert.equal(signup.headers.get("Cache-Control"), "no-store");
  assert.equal(
    (await POST(request({ token_hash: "expired", type: "email" }))).status,
    400,
  );
  const cookie = recovery.cookies.get("santri-pemulihan-v1");
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.maxAge === 900);
  assert.equal(cookie.path, "/api/auth/pemulihan");
  const reqPemulihan = (method: string, penanda = "", body?: unknown, origin = "https://pondok.test") =>
    new NextRequest("https://pondok.test/api/auth/pemulihan", {
      method,
      headers: {
        origin, "content-type": "application/json",
        ...(penanda ? { cookie: `santri-pemulihan-v1=${encodeURIComponent(penanda)}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const penanda = cookie.value;
  assert.equal((await periksa(reqPemulihan("GET"))).status, 401, "Sesi biasa tidak membuka reset");
  assert.equal((await periksa(reqPemulihan("GET", penanda))).status, 200);
  sesi = "sesi-baru";
  assert.equal((await periksa(reqPemulihan("GET", penanda))).status, 401, "Sesi lain ditolak");
  assert.equal((await simpan(reqPemulihan("POST", penanda, { password: "dummy-baru-123" }))).status, 401);
  sesi = "sesi-pemulihan";
  akun = "akun-lain";
  assert.equal((await periksa(reqPemulihan("GET", penanda))).status, 401, "Akun lain ditolak");
  akun = "akun-wali";
  assert.equal((await simpan(reqPemulihan("POST", penanda, { password: "pendek" }))).status, 400);
  assert.equal((await simpan(reqPemulihan("POST", penanda, { password: "dummy-baru-123" }, "https://evil.test"))).status, 403);
  assert.equal(updates, 0);
  galatSandi = { code: "same_password", message: "same" };
  assert.equal((await simpan(reqPemulihan("POST", penanda, { password: "dummy-baru-123" }))).status, 400);
  galatSandi = null;
  const selesai = await simpan(reqPemulihan("POST", penanda, { password: "dummy-baru-123" }));
  assert.equal(selesai.status, 200);
  assert.equal(selesai.cookies.get("santri-pemulihan-v1")?.maxAge, 0);
  assert.equal(selesai.headers.get("Cache-Control"), "no-store");
  assert.equal(signouts, 1);
  assert.equal(updates, 2);
  const cb = (query: string) => callback(new NextRequest("https://pondok.test/auth/callback?" + query));
  const legacy = await cb("code=valid&next=%2Fatur-sandi&sb_flow_id=flow-123");
  assert.equal(flowId, "flow-123", "ID flow PKCE diteruskan");
  assert.equal(legacy.headers.get("location"), "https://pondok.test/atur-sandi");
  assert.ok(legacy.cookies.get("santri-pemulihan-v1")?.httpOnly);
  assert.equal((await cb("code=expired&next=%2Fatur-sandi")).headers.get("location"), "https://pondok.test/atur-sandi?auth=tautan-tidak-valid");
  jenisRedirect = "signup";
  assert.equal((await cb("code=valid&next=%2Fatur-sandi")).headers.get("location"), "https://pondok.test/atur-sandi?auth=tautan-tidak-valid");
  assert.equal((await cb("code=valid&next=https%3A%2F%2Fevil.test")).headers.get("location"), "https://pondok.test/");
  assert.equal((await cb("code=valid&next=%2Flogin")).headers.get("location"), "https://pondok.test/login");
  assert.equal(galatPermintaanPemulihan(null), null);
  assert.equal(galatPermintaanPemulihan({code: "user_not_found"}), null);
  assert.ok(galatPermintaanPemulihan({status: 429})?.includes("Terlalu banyak"));
  assert.ok(galatPermintaanPemulihan({status: 500, message: "Error sending recovery email"})?.includes("belum berhasil"));
  assert.ok(galatPermintaanPemulihan({code: "email_address_not_authorized"})?.includes("belum berhasil"));
  console.log("PASS: recovery request errors, verification, callback PKCE with flow ID, cross-origin, expiry/replay, session/account binding, password validation/update, cookie consumption and logout (Auth mocked).");
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
