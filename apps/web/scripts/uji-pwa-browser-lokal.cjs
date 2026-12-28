/* Actual Chromium service worker + actual Next production UI, dummy Auth/REST.
 * Optional Playwright installed outside application. Use ONLY a disposable
 * build with NEXT_PUBLIC_SUPABASE_URL=https://stage4-qa.supabase.co and dummy key.
 * Proxy upstream and browser host are always loopback; all external requests
 * are intercepted/blocked. No real login, email or DB mutations.
 */
const assert=require("node:assert/strict"), http=require("node:http"), fs=require("node:fs"), path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const upstream=new URL(process.env.P4_WEB_URL||"http://127.0.0.1:3188");
assert.ok(upstream.protocol==="http:"&&upstream.hostname==="127.0.0.1"&&upstream.port&&upstream.pathname==="/"&&!upstream.username&&!upstream.password&&!upstream.search&&!upstream.hash,"Only disposable loopback Next build is allowed");
const worker=fs.readFileSync(path.resolve(__dirname,"../public/sw.js"),"utf8");
const version=worker.match(/const CACHE = "([^"]+)"/)?.[1];assert.ok(version);
let rev=0;const fake="https://stage4-qa.supabase.co";
const user={id:"00000000-0000-4000-8000-000000000041",aud:"authenticated",role:"authenticated",email:"p4-fixture@example.invalid",app_metadata:{provider:"email",providers:["email"]},user_metadata:{},created_at:"2026-01-01T00:00:00Z"};
const token=[{alg:"HS256",typ:"JWT"},{sub:user.id,role:"authenticated",aud:"authenticated",exp:Math.floor(Date.now()/1000)+3600}].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")+".dummy";
const session={access_token:token,refresh_token:"qa-p4-invalid",expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user};
const klass={id:"00000000-0000-4000-8000-000000000031",tingkat:1,nama:"Kelas Fiksi"};
const pupil={id:"00000000-0000-4000-8000-000000000051",nama:"P4 Santri Fiksi",nama_ayah_wali:"P4 Wali Fiksi",kelas_id:klass.id,kelas:klass,nis:"P4-DUMMY",status_aktif:true};
const profile={id:user.id,nama:"P4 Pengajar Fiksi",peran:"pengajar_hifzh",peran_tambahan:[]};
const proxy=http.createServer((req,res)=>{
  if(req.url==="/sw.js"){
    const src=rev?worker.replace(version,version+"-p4-update"):worker;
    res.writeHead(200,{"content-type":"application/javascript","cache-control":"no-store","service-worker-allowed":"/"});
    return res.end(src);
  }
  // Browser recovery UI only; never forward test passwords to a Next auth API.
  if(req.url==="/api/auth/pemulihan"){
    res.writeHead(401,{"content-type":"application/json","cache-control":"no-store"});
    return res.end('{"error":"Invalid dummy recovery"}');
  }
  const u=new URL(req.url,upstream);
  if(u.origin!==upstream.origin){res.writeHead(400);return res.end();}
  const request=http.request(u,{method:req.method,headers:{...req.headers,host:upstream.host}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
  request.on("error",()=>{res.writeHead(502);res.end();});req.pipe(request);
});
let browser,origin;
async function context(width,height,{standalone=true,logged=true,recovery=401}={}){
  const c=await browser.newContext({viewport:{width,height},isMobile:width<768,hasTouch:width<768,deviceScaleFactor:1,locale:"id-ID",timezoneId:"Asia/Jakarta",serviceWorkers:"allow"});
  await c.addInitScript(standalone=>{Object.defineProperty(navigator,"standalone",{value:standalone,configurable:true});localStorage.setItem("santri.sambutan.selesai","1")},standalone);
  if(logged)await c.addCookies([{name:"sb-stage4-qa-auth-token",value:"base64-"+Buffer.from(JSON.stringify(session)).toString("base64url"),domain:"127.0.0.1",path:"/"}]);
  const stats={recoveryPosts:0,emailRequests:0,apiWrites:0,unexpected:[]};
  await c.route("**/*",async r=>{
    const req=r.request(),u=new URL(req.url()),method=req.method();
    if(u.origin===origin){
      if(u.pathname==="/api/auth/pemulihan"){
        if(method==="POST")stats.recoveryPosts++;
        const status=method==="POST"?200:recovery;
        return r.fulfill({status,contentType:"application/json",headers:{"cache-control":"no-store"},body:JSON.stringify(status===200?{berhasil:true}:{error:"Dummy session error"})});
      }
      return r.continue();
    }
    if(u.origin!==fake){stats.unexpected.push(u.origin);return r.abort();}
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-expose-headers":"content-range","cache-control":"no-store"};
    if(method==="OPTIONS")return r.fulfill({status:204,headers});
    const table=u.pathname.split("/").pop(),single=req.headers().accept?.includes("vnd.pgrst.object");
    let data=[],status=200;
    if(u.pathname==="/auth/v1/user"){data=user;}
    else if(u.pathname==="/auth/v1/recover"&&method==="POST"){stats.emailRequests++;data={};}
    else if(u.pathname.startsWith("/auth/v1/")){data=session;}
    else if(table==="profiles"){data=[profile];}
    else if(table==="pengajar_kelas"){data=[{profile_id:user.id,kelas_id:klass.id,peran:"pengajar_hifzh"}];}
    else if(table==="santri"){data=[pupil];}
    else if(table==="kelas"){data=[klass];}
    else if(method!=="GET"&&method!=="HEAD"&&!u.pathname.includes("/rpc/")){if(table==="hifzh_setoran")stats.apiWrites++;status=403;data={message:"No mutations in browser P4"};}
    if(Array.isArray(data)){headers["content-range"]=data.length?"0-"+(data.length-1)+"/"+data.length:"*/0";if(single)data=data[0]??null;}
    return r.fulfill({status,headers,contentType:"application/json",body:JSON.stringify(data)});
  });
  return {c,stats};
}
async function cachePaths(p){
  return p.evaluate(async()=>{const keys=await caches.keys();const obj={};for(const k of keys){obj[k]=(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname).sort();}return obj;});
}
const publicPaths=["/brand/logo-192.png","/brand/logo-512.png","/offline.html"];
async function main(){
  // Verify the upstream is the explicitly dummy build before touching UI.
  const meta=await fetch(upstream,{redirect:"error"});assert.ok(meta.ok);
  assert.equal(process.env.P4_DUMMY_BUILD,"1","Confirm a disposable build with dummy Supabase via P4_DUMMY_BUILD=1");
  await new Promise((resolve,reject)=>{proxy.once("error",reject);proxy.listen(0,"127.0.0.1",resolve);});
  origin="http://127.0.0.1:"+proxy.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
  // Mobile installed-window simulation, actual PWA registration / navigation.
  for(const width of [320,390]){
    rev=0;
    const {c,stats}=await context(width,844);
    const p=await c.newPage();p.setDefaultTimeout(15_000);
    const errors=[];p.on("pageerror",e=>errors.push(String(e)));
    try{
      await p.goto(origin+"/hifzh",{waitUntil:"domcontentloaded"});
      await p.getByRole("heading",{name:"Hifzh",exact:true}).first().waitFor();
      const form=p.getByRole("form",{name:"Form setoran hafalan"});
      await form.waitFor();
      await p.getByRole("combobox",{name:"Santri",exact:true}).click();
      await p.getByRole("option",{name:/P4 Santri Fiksi/}).click();
      const field=form.getByLabel("Halaman",{exact:true});
      await field.fill("9");
      await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
      assert.deepEqual(await cachePaths(p),{[version]:publicPaths});
      // New actual SW script (only cache version changed), controlled page
      // should show the update prompt and leave its unsaved draft alone.
      rev=1;
      await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
      await p.getByText("Versi aplikasi baru tersedia. Simpan isian terlebih dahulu sebelum memperbarui.").waitFor();
      assert.equal(await field.inputValue(),"9");
      await p.getByRole("button",{name:"Nanti",exact:true}).click();
      assert.equal(await field.inputValue(),"9");
      // controllerchange can precede completion of activate.waitUntil.
      const end=Date.now()+10_000;
      while(Date.now()<end){
        const keys=await p.evaluate(()=>caches.keys());
        if(keys.length===1&&keys[0]===version+"-p4-update")break;
        await p.waitForTimeout(200);
      }
      assert.deepEqual(await cachePaths(p),{[version+"-p4-update"]:publicPaths});
      assert.equal(stats.apiWrites,0);
      console.log("PASS",width,"actual SW update: draft stays, old cache removed, only public assets");
      await c.setOffline(true);
      await p.goto(origin+"/hifzh?tab=riwayat",{waitUntil:"domcontentloaded"});
      await p.getByRole("heading",{name:"Yuk, sambungkan kembali."}).waitFor();
      assert.equal(await p.getByText("P4 Santri Fiksi").count(),0);
      assert.equal(await p.locator("img").evaluate(img=>img.complete&&img.naturalWidth>0),true);
      assert.deepEqual(await cachePaths(p),{[version+"-p4-update"]:publicPaths});
      await c.setOffline(false);
      await p.getByRole("button",{name:"Coba lagi",exact:true}).click();
      await p.getByRole("heading",{name:"Hifzh",exact:true}).first().waitFor();
      assert.ok(!(await p.getByText("Yuk, sambungkan kembali.").count()));
      assert.deepEqual(errors,[]);
      console.log("PASS",width,"offline navigation hides private UI, logo cached, reconnect retry restores Hifzh");
    }finally{await c.close();}
  }
  // Ordinary (not standalone) browser: install gate + recovery exceptions.
  rev=0;
  const {c,stats}=await context(390,844,{standalone:false,logged:false,recovery:200});
  const p=await c.newPage();p.setDefaultTimeout(15_000);
  try{
    await p.goto(origin+"/",{waitUntil:"domcontentloaded"});
    await p.getByRole("heading",{name:"Pasang aplikasi"}).waitFor();
    await p.getByRole("button",{name:"Cara memasang",exact:true}).click();
    await p.getByRole("dialog").waitFor();
    await p.getByRole("button",{name:"Tutup petunjuk"}).click();
    console.log("PASS normal mobile browser install gate and help");
    await p.goto(origin+"/lupa-sandi",{waitUntil:"domcontentloaded"});
    await p.getByRole("heading",{name:"Lupa Kata Sandi"}).waitFor();
    await p.getByLabel("Alamat surel akun").fill("p4-fixture@example.invalid");
    await p.getByRole("button",{name:"Kirim tautan atur ulang"}).click();
    await p.getByText(/Permintaan diterima/).waitFor();assert.equal(stats.emailRequests,1);
    await p.goto(origin+"/atur-sandi",{waitUntil:"domcontentloaded"});
    await p.getByLabel("Kata sandi baru",{exact:true}).fill("P4-Dummy-Password!");
    await p.getByLabel("Konfirmasi kata sandi baru",{exact:true}).fill("P4-Dummy-Wrong!");
    await p.getByRole("button",{name:"Simpan kata sandi baru"}).click();
    await p.getByText("Konfirmasi kata sandi tidak sama. Periksa kembali.").waitFor();assert.equal(stats.recoveryPosts,0);
    await p.getByLabel("Konfirmasi kata sandi baru",{exact:true}).fill("P4-Dummy-Password!");
    await p.getByRole("button",{name:"Simpan kata sandi baru"}).click();
    await p.getByText(/Kata sandi baru tersimpan/).waitFor();assert.equal(stats.recoveryPosts,1);
    console.log("PASS browser recovery request, mismatch validation, successful dummy reset");
  }finally{await c.close();}
  const expired=await context(390,844,{standalone:false,logged:false,recovery:401});
  try{
    const p=await expired.c.newPage();await p.goto(origin+"/atur-sandi",{waitUntil:"domcontentloaded"});
    await p.getByText(/Tautan atur ulang tidak valid atau sudah kedaluwarsa/).waitFor();
    assert.equal(await p.getByRole("button",{name:"Simpan kata sandi baru"}).count(),0);
    assert.equal(await p.getByRole("link",{name:"Minta tautan baru"}).count(),1);
    console.log("PASS expired recovery session shows no form");
  }finally{await expired.c.close();}
  console.log("PASS 7 PWA/recovery scenarios. Actual Chromium SW; simulated display mode and Auth/REST, no email delivery.");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();proxy.closeAllConnections();await new Promise(r=>proxy.close(r));});
