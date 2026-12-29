import assert from "node:assert/strict";
import { GET } from "../src/app/api/health/route";
import { onRequestError } from "../src/instrumentation";
import { jsonPrivat } from "../src/lib/server/permintaan-json";
import { batasWaktuSupabase, opsiTransportSupabase, sesiDitolak } from "../src/lib/jaringan";
async function main(){
  const health=GET();
  assert.equal(health.status,200);
  assert.equal(health.headers.get("cache-control"),"no-store");
  assert.deepEqual(await health.json(),{status:"ok",service:"web",scope:"liveness-only",release:"p5-2026-12-29"});
  assert.equal(batasWaktuSupabase("https://fixture.invalid/auth/v1/user"),12000);
  assert.equal(batasWaktuSupabase(new URL("https://fixture.invalid/storage/v1/object")),60000);
  assert.equal(batasWaktuSupabase(new Request("https://fixture.invalid/rest/v1/kehadiran")),25000);
  assert.equal(opsiTransportSupabase().db.retry,false);
  assert.equal(sesiDitolak({status:401}),true);
  assert.equal(sesiDitolak({status:503}),false);
  assert.equal(sesiDitolak({name:"AuthRetryableFetchError",status:0}),false);
  const logs:string[]=[];
  const oldError=console.error, oldWarn=console.warn;
  try {
    console.error=(msg)=>logs.push(String(msg));console.warn=(msg)=>logs.push(String(msg));
    await onRequestError(new Error("DUMMY-PRIVATE-SECRET"),{path:"/akun?token=DUMMY-PRIVATE-SECRET",method:"POST",headers:{authorization:"DUMMY-PRIVATE-SECRET"}},{routerKind:"App Router",routePath:"/akun/[id]",routeType:"render",revalidateReason:undefined});
    const response=jsonPrivat({error:"DUMMY-PRIVATE-SECRET"},503);
    assert.equal(response.status,503);assert.equal(response.headers.get("cache-control"),"no-store");
    jsonPrivat({error:"dummy"},401);
    assert.deepEqual(logs.map(line=>JSON.parse(line)),[{event:"santri.server_error",kind:"render"},{event:"santri.api_unavailable",status:503}]);
    assert.ok(!logs.join("").includes("DUMMY-PRIVATE-SECRET"));
  }finally{console.error=oldError;console.warn=oldWarn;}
  console.log("PASS liveness no-store, shared transport limits, distinction auth/network and redacted operational logs");
}
main().catch(e=>{console.error(e);process.exitCode=1});
