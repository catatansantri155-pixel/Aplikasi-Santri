/** Smoke test of actual built web. Run ONLY on disposable dummy Next server.
 * No valid credentials or real user data; no successful mutation requests. */
import assert from "node:assert/strict";
const base = new URL(process.env.QA_WEB_URL || "http://127.0.0.1:3188");
assert.ok(process.env.QA_DUMMY_BUILD === "1", "Konfirmasi build dummy melalui QA_DUMMY_BUILD=1");
assert.ok(base.protocol==="http:" && base.hostname==="127.0.0.1" && base.port &&
  base.pathname==="/" && !base.username && !base.password && !base.search && !base.hash,
  "Hanya server loopback QA");
let checks=0;
async function check(path, status, checkBody, init={}) {
  const res=await fetch(new URL(path,base),{...init,redirect:"manual",signal:AbortSignal.timeout(15000)});
  assert.ok([status].flat().includes(res.status), `${path}: HTTP ${res.status}`);
  await checkBody?.(res);
  checks++; console.log("PASS",init.method||"GET",path,res.status);
}
const noStore = res=>assert.match(res.headers.get("cache-control")||"",/no-store/);
await check("/api/health",200,async res=>{
  noStore(res);
  assert.deepEqual(await res.json(),{status:"ok",service:"web",scope:"liveness-only",release:"p5-2026-12-29"});
});
await check("/manifest.webmanifest",200,async res=>{
  const m=await res.json(); assert.equal(m.display,"standalone");
  assert.equal(m.start_url,"/"); assert.equal(m.scope,"/");
  assert.ok(m.icons.some(x=>x.sizes==="192x192"));assert.ok(m.icons.some(x=>x.sizes==="512x512"));
});
await check("/sw.js",200,async res=>{
  noStore(res);assert.equal(res.headers.get("service-worker-allowed"),"/");
  assert.match(await res.text(),/santri-public-v4/);
});
for (const path of ["/brand/logo-192.png","/brand/logo-512.png","/offline.html"]) {
  await check(path,200,async res=>assert.ok((await res.arrayBuffer()).byteLength>100));
}
const id="d0000000-0000-4000-8000-000000000001";
for (const path of ["/","/admin","/akun","/atur-sandi","/banner","/catatan","/daftar",
  "/diniyyah","/ekstrakurikuler","/grafik","/hifzh","/informasi","/informasi/"+id,
  "/kalender","/kehadiran","/kesehatan","/keuangan","/keuangan/"+id,
  "/konfirmasi-email","/lainnya","/laporan","/login","/lupa-sandi","/menu","/notifikasi",
  "/olahraga","/perizinan","/perizinan/"+id,"/rekap","/sambutan","/santri","/santri/"+id]) {
  await check(path,200,async res=>{
    assert.match(res.headers.get("content-type")||"",/text\/html/);
    assert.equal(res.headers.get("x-content-type-options"),"nosniff");
    assert.equal(res.headers.get("x-frame-options"),"DENY");
    assert.match(res.headers.get("content-security-policy")||"",/frame-ancestors 'none'/);
    if (["/atur-sandi","/konfirmasi-email","/lupa-sandi"].includes(path)) {
      noStore(res); assert.equal(res.headers.get("referrer-policy"),"no-referrer");
    }
    const html=await res.text();assert.match(html,/<html/);
    assert.ok(!html.includes("SUPABASE_SERVICE_ROLE_KEY"));
  });
}
for (const path of ["/api/auth/konfirmasi","/api/auth/pemulihan"]) {
  await check(path,403,noStore,{method:"POST",headers:{"origin":"https://fixture.invalid","content-type":"application/json"},body:"{}"});
  await check(path,400,noStore,{method:"POST",headers:{"origin":base.origin,"content-type":"application/json"},body:"{}"});
}
await check("/api/auth/pemulihan",401,noStore);
await check("/api/admin/akun-guru",[401,501],noStore); // 501 if server service key deliberately absent
await check("/api/admin/buat-akun",[401,501],noStore,{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
await check("/api/admin/buat-akun",405);
console.log("LULUS",checks,"pemeriksaan HTTP build dummy; tidak menguji hak akses akun atau database hosted.");
