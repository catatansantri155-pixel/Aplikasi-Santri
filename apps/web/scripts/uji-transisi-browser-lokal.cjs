/* Chromium: lihat setiap frame yang telah berisi DOM, dengan Auth/REST
 * dummy yang sengaja diperlambat. Tidak mengirim data ke Supabase nyata.
 * Jalankan hanya terhadap Next production build dummy pada loopback. */
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = new URL(process.env.QA_WEB_URL || "http://127.0.0.1:3188");
assert.equal(base.protocol, "http:");
assert.equal(base.hostname, "127.0.0.1");
assert.equal(base.pathname, "/");
assert.ok(base.port && !base.username && !base.password && !base.search && !base.hash);
assert.equal(process.env.QA_DUMMY_BUILD, "1");
const fake = "https://stage4-qa.supabase.co";
const uid = "00000000-0000-4000-8000-000000000041";
const sid = "00000000-0000-4000-8000-000000000051";
const kid = "00000000-0000-4000-8000-000000000031";
const detail = "00000000-0000-4000-8000-000000000061";
const user = { id: uid, aud: "authenticated", role: "authenticated", email: "qa-frame@example.invalid", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const token = [{ alg: "HS256", typ: "JWT" }, { sub: uid, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now()/1000)+3600 }].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")+".dummy";
const session = { access_token: token, refresh_token: "qa-frame-invalid", expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, token_type: "bearer", user };
const klass = { id: kid, tingkat: 1, nama: "Kelas QA" };
const pupil2Id = "00000000-0000-4000-8000-000000000052";
const pupil = { id: sid, nama: "Santri QA", nama_ayah_wali: "Wali QA", kelas_id: kid, kelas: klass, nis: "QA-001", status_aktif: true };
const routes = {
  admin: ["/","/santri","/santri/"+sid,"/kehadiran","/hifzh","/hifzh?tab=riwayat","/hifzh?tab=ujian","/diniyyah","/ekstrakurikuler","/catatan","/olahraga","/kalender","/kesehatan","/perizinan","/perizinan/"+detail,"/keuangan","/keuangan/"+detail,"/laporan","/laporan?tab=tabel","/laporan?tab=unduh","/rekap","/grafik","/admin","/akun","/notifikasi","/informasi","/informasi/"+detail,"/banner","/lainnya","/menu"],
  pengajar_hifzh: ["/","/hifzh","/hifzh?tab=riwayat","/hifzh?tab=ujian","/kehadiran","/santri","/laporan","/akun"],
  pengajar_diniyyah: ["/","/diniyyah","/diniyyah?tab=ujian","/kehadiran","/santri","/akun"],
  pengajar_ekstrakurikuler: ["/","/ekstrakurikuler","/kehadiran","/santri","/akun"],
  musyrif: ["/","/catatan","/olahraga","/perizinan","/kesehatan","/akun"],
  wali: ["/","/santri","/santri/"+sid,"/perizinan","/keuangan","/laporan","/akun"],
};
async function context(browser, role, width, theme) {
  const c = await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,locale:"id-ID",serviceWorkers:"block"});
  await c.addInitScript(({theme})=>{
    Object.defineProperty(navigator,"standalone",{value:true,configurable:true});
    localStorage.setItem("santri.sambutan.selesai","1");
    localStorage.setItem("santri.tampilan.tema",theme);
    window.__kedipan = [];
    function check() {
      if(document.body) {
        const text = document.body.innerText;
        const marker = text.match(/DATA CONTOH\s*[·•]|TAHAP SCAFFOLD|Mode contoh\s*[·•]|Pengguna Contoh/iu);
        const demo = [...document.querySelectorAll(".penanda-tahap,.beranda-mode-contoh,.beranda-menu-skeleton,.rangka-baris")].find(e=>{
          const r=e.getBoundingClientRect(),s=getComputedStyle(e);
          return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&!e.closest("[inert],[hidden],[aria-hidden=true]");
        });
        const radial = /radial-gradient/i.test(getComputedStyle(document.body).backgroundImage);
        const found=marker?.[0] || (demo && demo.className) || (radial && "latar radial lama");
        if(found && window.__kedipan.length<20) window.__kedipan.push(String(found));
      }
      requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  },{theme});
  if(role) await c.addCookies([{name:"sb-stage4-qa-auth-token",value:"base64-"+Buffer.from(JSON.stringify(session)).toString("base64url"),domain:base.hostname,path:"/"}]);
  const nilaiDummy = [];
  let gagalSetoran = false;
  await c.route("**/*",async r=>{
    const req=r.request(),u=new URL(req.url()),method=req.method();
    if(u.origin===base.origin) return r.continue();
    if(u.origin!==fake) return r.abort();
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PATCH,OPTIONS","access-control-expose-headers":"content-range","cache-control":"no-store"};
    if(method==="OPTIONS") return r.fulfill({status:204,headers});
    const table=u.pathname.split("/").pop(),single=req.headers().accept?.includes("vnd.pgrst.object");
    let data=[],status=200;
    if(u.pathname==="/auth/v1/user"){await new Promise(x=>setTimeout(x,120));data=user;}
    else if(u.pathname.startsWith("/auth/v1/")) data=session;
    else if(table==="profiles"){await new Promise(x=>setTimeout(x,220));data=[{id:uid,nama:"Akun QA",peran:role,peran_tambahan:[]}];}
    else if(table==="santri"){await new Promise(x=>setTimeout(x,240));data=role==="pengajar_diniyyah" && !single ? [pupil,{...pupil,id:pupil2Id,nama:"Santri QA Dua",nis:"QA-002"}] : [pupil];}
    else if(table==="olahraga_sesi" && method==="GET") data=[{id:detail,tanggal:"2026-12-31",kegiatan:"Lari QA",pengisi_id:uid}];
    else if(table==="semester") data=[{id:detail,nama:"Semester QA",jenis:"genap",tahun_ajaran:"2026/2027",tanggal_mulai:"2026-12-01",tanggal_selesai:"2027-06-30"}];
    else if(["diniyyah_nilai_harian","diniyyah_ujian","hifzh_ujian"].includes(table)){
      if(method==="POST" || method==="PATCH"){
        const n=req.postDataJSON();
        const baris={...n,id:detail,pengisi:{nama:"Akun QA"},semester:{jenis:"genap",nama:"Semester QA"},hasil:"M"};
        if(table==="hifzh_ujian"){
          const lama=nilaiDummy.find(x=>x.table===table && ("eq."+x.baris.id)===u.searchParams.get("id"));
          if(method==="PATCH" && !gagalSetoran){gagalSetoran=true;status=503;data={message:"QA: koneksi terputus"};}
          else {
            const kb=Number(n.kb)+Math.floor((Number(n.kk)+Math.floor(Number(n.rg)/3))/3);
            Object.assign(baris,{id:lama?.baris.id ?? detail+"-"+n.juz,santri_id:lama?.baris.santri_id??n.santri_id,semester_id:lama?.baris.semester_id??n.semester_id,hasil:kb===0?"M":kb<=2?"BS":kb<=4?"B":kb<=7?"C":kb<=10?"K":"G"});
            if(lama) lama.baris=baris;else nilaiDummy.push({table,baris});
            data=[baris];
          }
        }else{nilaiDummy.push({table,baris});data=[baris];}
      } else data=nilaiDummy.filter(n=>n.table===table && (!u.searchParams.get("santri_id") || u.searchParams.get("santri_id")==="eq."+n.baris.santri_id)).map(n=>n.baris);
    }
    else if(table==="kelas") data=[klass];
    else if(table==="pengajar_kelas") data=[{profile_id:uid,kelas_id:kid,peran:role}];
    else if(table==="hifzh_setoran"){await new Promise(x=>setTimeout(x,280));data=[];}
    else if(method!=="GET"&&method!=="HEAD"&&!u.pathname.includes("/rpc/")){status=403;data={message:"QA: no mutation"};}
    if(Array.isArray(data)){headers["content-range"]=data.length?"0-"+(data.length-1)+"/"+data.length:"*/0";if(single)data=data[0]??null;}
    return r.fulfill({status,headers,contentType:"application/json",body:JSON.stringify(data)});
  });
  return c;
}
async function noFlash(p, label) {
  assert.deepEqual(await p.evaluate(()=>window.__kedipan),[],label);
}
async function visit(p,path,role) {
  await p.goto(base.origin+path,{waitUntil:"domcontentloaded"});
  await p.locator(".kerangka[data-halaman]:not([inert]) main.konten").waitFor({state:"visible",timeout:20000});
  // Verify the actual Hifzh page after delayed profile/data, not merely the shell.
  if(path.startsWith("/hifzh")&&(role==="admin"||role==="pengajar_hifzh"))
    await p.getByRole("heading",{name:"Hifzh",exact:true}).waitFor({timeout:20000});
  await p.waitForTimeout(900);
  await noFlash(p,role+" "+path);
  console.log("PASS tidak ada kedipan contoh:",role,path);
}
(async()=>{
 const b=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 let count=0;
 try{
   // Role contexts isolated, run two at a time to avoid overwhelming the build.
   const entries=Object.entries(routes);
   for(let i=0;i<entries.length;i+=2) await Promise.all(entries.slice(i,i+2).map(async ([role,paths],j)=>{
     const c=await context(b,role,390,(i+j)%2?"gelap":"terang");
     try{
       const p=await c.newPage();
       const errors=[];p.on("pageerror",e=>errors.push(String(e)));
       for(const path of paths){await visit(p,path,role);count++;}
       await visit(p,"/lainnya",role);
       await p.locator("[data-kisi-fitur] a").first().waitFor({state:"visible"});
       for(const width of [320,390,1280]){
         await p.setViewportSize({width,height:844});
         const valid=await p.evaluate(()=>Array.from(document.querySelectorAll("[data-kisi-fitur]")).every(grid=>{
           if(getComputedStyle(grid).gridTemplateColumns.split(" ").length!==4) return false;
           return Array.from(grid.querySelectorAll("a")).every(link=>{
             const style=getComputedStyle(link);
             const icon=link.querySelector("img").getBoundingClientRect();
             const label=link.querySelector("strong").getBoundingClientRect();
             return style.backgroundColor==="rgba(0, 0, 0, 0)" && style.borderTopWidth==="0px" &&
               style.boxShadow==="none" && !link.querySelector("svg") && label.top>=icon.bottom &&
               Math.abs(label.left+label.width/2-icon.left-icon.width/2)<2 && link.scrollWidth<=link.clientWidth+1;
           });
         }));
         assert.ok(valid,role+" ikon Lainnya "+width);
       }
       await p.setViewportSize({width:390,height:844});
       if(role==="pengajar_hifzh"){
         await visit(p,"/",role);
         await p.locator(".nav-bawah a[href='/hifzh']").click();
         await p.getByRole("heading",{name:"Hifzh",exact:true}).waitFor({timeout:20000});
         await p.waitForTimeout(300);
         await noFlash(p,"navigasi client ke Hifzh");
         assert.equal(await p.getByRole("form",{name:"Form setoran hafalan"}).count(),1);
         count++;
       }
       if(role==="pengajar_diniyyah"){
         for(const [path,table] of [["/diniyyah","diniyyah_nilai_harian"],["/diniyyah?tab=ujian","diniyyah_ujian"]]){
           await p.goto(base.origin+path,{waitUntil:"domcontentloaded"});
           const nilai=p.getByRole("spinbutton",{name:"Nilai Santri QA",exact:true});
           await nilai.fill("0");
           await p.getByRole("spinbutton",{name:"Nilai Santri QA Dua",exact:true}).fill("87");
           const reqs=[];
           const listener=r=>{if(r.method()==="POST"&&r.url().includes("/"+table+"?"))reqs.push(r.postDataJSON());};
           p.on("request",listener);
           await p.getByRole("button",{name:"SIMPAN 2 NILAI"}).click();
           await p.getByText("2 nilai tersimpan.",{exact:true}).waitFor();
           assert.deepEqual(reqs.map(v=>[v.santri_id,v.nilai]).sort(),[[sid,0],[pupil2Id,87]].sort());
           p.off("request",listener);
           assert.equal(await nilai.inputValue(),"0");
           assert.equal(await p.getByRole("spinbutton",{name:"Nilai Santri QA Dua",exact:true}).inputValue(),"87");
           console.log("PASS simpan nilai dua santri satu layar",table);
         }
       }
       if(role==="pengajar_hifzh"){
         await p.goto(base.origin+"/hifzh?tab=ujian",{waitUntil:"domcontentloaded"});
         await p.getByRole("combobox",{name:"Santri yang diuji"}).click();
         await p.getByRole("option",{name:/Santri QA/}).click();
         const form=p.getByRole("form",{name:"Form ujian per juz"});
         await form.getByLabel("Juz",{exact:true}).selectOption("1");
         await form.getByLabel("Halaman awal",{exact:true}).fill("1");
         await form.getByLabel("Halaman akhir",{exact:true}).fill("2");
         await form.getByLabel("Jumlah RG · Ragu",{exact:true}).fill("3");
         await form.getByRole("button",{name:"SIMPAN SETORAN & LANJUT"}).click();
         await form.getByText("Setoran 1 Juz 1 tersimpan ke database.",{exact:true}).waitFor();
         // Buka ulang halaman: setoran 1 harus dipulihkan dari REST.
         await p.reload({waitUntil:"domcontentloaded"});
         await p.getByRole("combobox",{name:"Santri yang diuji"}).click();
         await p.getByRole("option",{name:/Santri QA/}).click();
         await form.getByLabel("Juz",{exact:true}).selectOption("1");
         assert.equal(await form.getByLabel("Halaman awal",{exact:true}).inputValue(),"3");
         for(let i=2;i<=5;i++){
           assert.equal(await form.getByLabel("Halaman awal",{exact:true}).inputValue(),String(i*2-1));
           await form.getByLabel("Halaman akhir",{exact:true}).fill(String(i*2));
           await form.getByLabel("Jumlah RG · Ragu",{exact:true}).fill("3");
           const simpan=form.getByRole("button",{name:"SIMPAN SETORAN & LANJUT"});
           if(i===2){
             await simpan.click();
             await form.getByRole("alert").filter({hasText:"QA: koneksi terputus"}).waitFor();
             assert.equal(await form.getByLabel("Halaman akhir",{exact:true}).inputValue(),"4");
           }
           if(i===5){
             const req=p.waitForRequest(r=>r.method()==="PATCH" && r.url().includes("/hifzh_ujian?"));
             await form.getByLabel("Juz",{exact:true}).selectOption("2");
             const data=(await req).postDataJSON();
             assert.equal(data.setoran.length,5);
             assert.equal(data.halaman,10);
             assert.equal(data.rg,15);
             assert.deepEqual(data.setoran.map(x=>x.halamanAwal),[1,3,5,7,9]);
             await form.getByLabel("Juz",{exact:true}).evaluate(e=>new Promise((res,rej)=>{let n=0;const t=setInterval(()=>{if(e.value==="2"){clearInterval(t);res(true)}else if(++n>50){clearInterval(t);rej(Error("Juz belum berpindah"))}},100)}));
             await form.getByLabel("Juz",{exact:true}).selectOption("1");
             assert.equal(await form.getByLabel("Halaman awal",{exact:true}).inputValue(),"11");
             await form.getByText("Setoran 5 ✓",{exact:true}).waitFor();
           } else {
             await simpan.click();
             await form.getByText("Setoran "+i+" Juz 1 tersimpan ke database.",{exact:true}).waitFor();
           }
         }
         console.log("PASS lima setoran tidak tertimpa, buka ulang, gagal simpan, dan pindah juz otomatis");
         console.log("PASS tombol SIMPAN Hifzh");
       }
       if(role.startsWith("pengajar_") || role==="musyrif"){
         const path=role==="musyrif"?"/olahraga":"/kehadiran";
         await p.goto(base.origin+path,{waitUntil:"domcontentloaded"});
         const status=p.locator(".pil-status--telat").first();
         await status.waitFor({state:"attached",timeout:15000});
         await status.evaluate(button=>button.click());
         await p.getByText(/Draf tersimpan otomatis/).first().waitFor({state:"attached"});
         const y=await p.evaluate(()=>{ window.scrollTo({top:320,behavior:"instant"});return window.scrollY; });
         assert.ok(y>0,role+" harus dapat digulir");
         await p.waitForTimeout(350);
         await p.close();
         const q=await c.newPage();
         await q.addInitScript(()=>{const now=Date.now.bind(Date); Date.now=()=>now()+16*60000;});
         await q.goto(base.origin+"/",{waitUntil:"domcontentloaded"});
         await q.waitForURL(url=>url.pathname.replace(/\/$/,"")===path,{timeout:15000});
         await q.locator('.pil-status--telat[aria-pressed="true"]').first().waitFor({state:"attached",timeout:15000});
         await q.waitForTimeout(350);
         assert.ok(Math.abs(await q.evaluate(()=>window.scrollY)-y)<5,role+" posisi gulir");
         console.log("PASS pulih setelah 16 menit simulasi",role,path,y);
       }
       assert.deepEqual(errors,[],role+" pageerror");
     }finally{await c.close();}
   }));
   for(const width of [320,1280]){
     const c=await context(b,"pengajar_hifzh",width,"gelap");
     try{const p=await c.newPage();await visit(p,"/hifzh","pengajar_hifzh");count++;}finally{await c.close();}
   }
   const c=await context(b,null,390,"terang");
   try{
     const p=await c.newPage();
     for(const path of ["/login","/daftar","/sambutan","/lupa-sandi","/atur-sandi","/konfirmasi-email"]){
       await p.goto(base.origin+path,{waitUntil:"domcontentloaded"});await p.waitForTimeout(500);await noFlash(p,path);count++;
     }
     await p.goto(base.origin+"/hifzh",{waitUntil:"domcontentloaded"});
     await p.waitForURL(/\/login(?:\?|$)/,{timeout:20000});
     assert.equal(await p.getByRole("heading",{name:"Hifzh",exact:true}).count(),0);
     await noFlash(p,"tanpa sesi");count++;
   }finally{await c.close();}
   console.log("PASS",count,"skenario transisi Chromium dengan Auth/REST dummy; tanpa mutasi database.");
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
