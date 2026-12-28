const { build } = require("esbuild");
const { spawnSync } = require("node:child_process");
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const out=path.resolve("node_modules/.cache/verifikasi-operasional.cjs");
(async()=>{
  try{
    // No Docker/hosted credentials needed: bad directory must reject before CLI.
    const guard=spawnSync(process.execPath,["scripts/qa-staging-local.cjs","--load",process.cwd()],{encoding:"utf8",timeout:10000});
    assert.equal(guard.status,1);
    assert.match(guard.stderr,/Bukan folder QA temporer/);
    const direct=spawnSync(process.execPath,["scripts/uji-beban-supabase-lokal.cjs"],{encoding:"utf8",timeout:10000});
    assert.equal(direct.status,1);
    assert.match(direct.stderr,/tidak dapat dijalankan langsung/);
    console.log("PASS staging load entrypoint rejects direct or non-QA directory");
    await build({entryPoints:["scripts/verifikasi-operasional.ts"],outfile:out,bundle:true,platform:"node",packages:"external",tsconfig:"tsconfig.json"});
    const r=spawnSync(process.execPath,[out],{stdio:"inherit",timeout:20000});
    if(r.error)throw r.error;
    process.exitCode=r.status??1;
  }finally{if(fs.existsSync(out))fs.unlinkSync(out);}
})().catch(e=>{console.error(e);process.exitCode=1});
