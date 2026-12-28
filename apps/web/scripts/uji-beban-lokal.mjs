/** Smoke/performance test for the isolated Next.js build only.
 * NO login, credentials, mutations, or requests to a remote deployment. */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
const base = new URL(process.env.P3_BASE_URL || "http://127.0.0.1:3188");
assert.ok(["127.0.0.1","localhost","[::1]"].includes(base.hostname) &&
  base.protocol === "http:" && !base.username && !base.password &&
  base.pathname === "/" && !base.search && !base.hash,
  "Only a loopback test server is permitted");
const routes = ["/", "/login", "/kehadiran", "/santri", "/manifest.webmanifest", "/images/menu/ekstrakurikuler.webp"];
async function get(path) {
  const start = performance.now();
  try {
    const res = await fetch(new URL(path,base), { signal: AbortSignal.timeout(30_000), redirect: "manual" });
    const bytes = (await res.arrayBuffer()).byteLength;
    return { path, ms: performance.now() - start, status: res.status, ok: res.ok && bytes > 0, bytes };
  } catch (e) {
    return { path, ms: performance.now()-start, status: 0, ok: false, error:String(e) };
  }
}
for(const p of routes) assert.ok((await get(p)).ok, "Warm-up failed: "+p);
let gagal=0;
for (const n of [10,25,50,100]) {
  const start=performance.now();
  // Launch concurrent independent read-only requests on a single isolated host.
  const results=await Promise.all(Array.from({length:n},(_,i)=>get(routes[i%routes.length])));
  const times=results.map(r=>r.ms).sort((a,b)=>a-b), errors=results.filter(r=>!r.ok);
  gagal+=errors.length;
  const p=(q)=>Math.round(times[Math.ceil(times.length*q)-1]);
  console.log(JSON.stringify({concurrent:n,success:n-errors.length,errors:errors.length,p50_ms:p(.5),p95_ms:p(.95),max_ms:p(1),elapsed_ms:Math.round(performance.now()-start)}));
  if(errors.length)console.error(errors.slice(0,5));
}
if(gagal)process.exitCode=1;
console.log("Smoke HTTP only; not a real simultaneous authenticated-user or database capacity test.");
