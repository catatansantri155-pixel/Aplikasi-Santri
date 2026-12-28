import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/admin/buat-akun/route";
async function main() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://dummy.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "qa-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "qa-service";
  let role = "admin", creates = 0, deletes = 0;
  let profileFail = false, deleteFail = false, archiveFail = false, duplicate = false, authFail = false, createFail = false;
  (globalThis as any).__adminClient = (_url: string, key: string) =>
    key === "qa-anon"
      ? { auth: { getUser: async (token: string) => ({
          data: { user: token === "test" && !authFail ? { id: "qa-caller" } : null },
          error: authFail ? { status: 503 } : null,
        }) } }
      : {
          auth: { admin: {
            createUser: async () => {
              creates++;
              return duplicate ? { error: { message: "already registered", status: 422 } } : createFail ? { error: { message: "network", status: 503 } } : { data: { user: { id: "qa-new" } }, error: null };
            },
            deleteUser: async () => { deletes++; return { error: deleteFail ? {} : null }; },
          }},
          from: (table: string) => ({
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { peran: role }, error: null }) }) }),
            insert: async () => ({ error: (table === "profiles" ? profileFail : archiveFail) ? {} : null }),
          }),
        };
  const valid = { nama: "Akun Dummy", email: "qa@example.invalid", peran: "wali" };
  const check = async (body: unknown, status: number, authorization = "Bearer test") => {
    const response = await POST(new NextRequest("https://dummy.invalid/api/admin/buat-akun", {
      method: "POST", headers: { authorization, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return response.json();
  };
  await check(valid, 401, "test");
  await check(valid, 401, "Bearer invalid");
  for (role of ["pengajar_hifzh", "pengajar_diniyyah", "pengajar_ekstrakurikuler", "musyrif", "wali"]) await check(valid, 403);
  role = "admin";
  for (const body of [null, [], "text", {}, {...valid, peran: "admin"}, {...valid, nama: "x".repeat(201)}, {...valid, nama: "🌱".repeat(5000)}]) await check(body, 400);
  assert.equal(creates, 0);
  authFail = true;
  assert.match((await check(valid, 503)).error, /belum merespons/);
  assert.equal(creates, 0);
  authFail = false;
  createFail = true;
  assert.match((await check(valid, 503)).error, /belum terkonfirmasi/);
  assert.equal(creates, 1);
  createFail = false;
  duplicate = true;
  await check(valid, 400);
  duplicate = false; profileFail = true;
  assert.match((await check(valid, 500)).error, /akun dibatalkan/);
  deleteFail = true;
  assert.match((await check(valid, 500)).error, /belum terkonfirmasi/);
  assert.equal(deletes, 2);
  profileFail = false; archiveFail = true;
  assert.equal((await check(valid, 201)).arsipTercatat, false);
  archiveFail = false;
  const success = await check(valid, 201);
  assert.equal(success.arsipTercatat, true);
  assert.match(success.kataSandiSementara, /[A-Z]/);
  assert.match(success.kataSandiSementara, /[a-z]/);
  assert.match(success.kataSandiSementara, /[0-9]/);
  assert.match(success.kataSandiSementara, /[!@#$%^&*_-]/);
  assert.equal(success.kataSandiSementara.length, 18);
  console.log("PASS: admin API actual handler, five denied roles, token, transient auth/create errors without retry, invalid body, length, duplicate, rollback, rollback failure, archive, no-store (Supabase mocked).");
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
