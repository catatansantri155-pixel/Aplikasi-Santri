import { type DokumenLaporan, teksSel, waktuLaporan } from "./laporan-unduh";

/** PDF composed of high-resolution printed pages, supporting the browser's Unicode text shaping.
 * No printing dialog, tracking, remote renderer, or network requests. */
type Halaman = { jpeg: Uint8Array; w: number; h: number };
const encoder=new TextEncoder();
function pdfDariGambar(pages:Halaman[], width:number,height:number):Blob {
  const chunks:Uint8Array<ArrayBuffer>[]=[];const offsets:number[]=[0];let len=0;
  const push=(v:string|Uint8Array)=>{const b=typeof v==="string"?encoder.encode(v):new Uint8Array(v);chunks.push(b);len+=b.length;};
  function obj(id:number,body:string){offsets[id]=len;push(id+" 0 obj\n"+body+"\nendobj\n");}
  push("%PDF-1.4\n%SANTRI\n");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"] >>");
  pages.forEach((p,i)=>{
    const page=3+i*3,img=page+1,contents=page+2;
    obj(page,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+width+" "+height+"] /Resources << /XObject << /Im0 "+img+" 0 R >> >> /Contents "+contents+" 0 R >>");
    offsets[img]=len;push(img+" 0 obj\n<< /Type /XObject /Subtype /Image /Width "+p.w+" /Height "+p.h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpeg.length+" >>\nstream\n");push(p.jpeg);push("\nendstream\nendobj\n");
    const cmd="q "+width+" 0 0 "+height+" 0 0 cm /Im0 Do Q\n";obj(contents,"<< /Length "+encoder.encode(cmd).length+" >>\nstream\n"+cmd+"endstream");
  });
  const xref=len;push("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(let i=1;i<offsets.length;i++)push(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
  push("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(chunks,{type:"application/pdf"});
}
function splitText(ctx:CanvasRenderingContext2D,s:string,max:number) {
  const out:string[]=[];
  for(const para of s.split(/\r?\n/)){
    let line="";
    for(const word of para.split(/\s+/u)){
      if(!word)continue;
      const next=line?line+" "+word:word;
      if(ctx.measureText(next).width<=max){line=next;continue;}
      if(line){out.push(line);line="";}
      for(const ch of Array.from(word)){
        if(line&&ctx.measureText(line+ch).width>max){out.push(line);line="";}
        line+=ch;
      }
    }
    out.push(line||" ");
  }
  return out;
}
export async function pdfLaporan(d:DokumenLaporan):Promise<Blob>{
  const maxCols=Math.max(1,...d.bagian.map(b=>b.kolom.length));
  const W=maxCols>5?842:595,H=maxCols>5?595:842,margin=32,inner=W-margin*2,scale=2.4;
  const canvas=document.createElement("canvas");canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);
  const context=canvas.getContext("2d");if(!context)throw Error("PDF tidak dapat dibuat di perangkat ini. Gunakan CSV.");
  const ctx:CanvasRenderingContext2D=context;
  ctx.scale(scale,scale);ctx.textBaseline="top";
  const pages:Halaman[]=[],print=waktuLaporan();let y=0,started=false;
  const font=(size:number,bold=false)=>{ctx.font=(bold?"600 ":"400 ")+size+"px Arial, sans-serif";};
  const text=(s:string,x:number,yy:number,size=10,bold=false,color="#233a34")=>{font(size,bold);ctx.fillStyle=color;ctx.fillText(s,x,yy);};
  const rect=(x:number,yy:number,w:number,h:number,c:string)=>{ctx.fillStyle=c;ctx.fillRect(x,yy,w,h);};
  function wrapped(s:string,x:number,yy:number,width:number,size:number,bold=false,color="#233a34"){
    font(size,bold);const lines=splitText(ctx,s,width);for(const l of lines){text(l,x,yy,size,bold,color);yy+=size*1.4;}return yy;
  }
  async function finish(){
    if(!started)return;
    rect(margin,H-29,inner,0.7,"#d1ded8");text("Monitoring Santri · "+(d.contoh?"DATA CONTOH FIKSI":"Data sesuai hak akses"),margin,H-20,8,false,"#647770");
    text("Halaman "+(pages.length+1),W-margin-68,H-20,8,false,"#647770");
    const blob=await new Promise<Blob>((res,rej)=>canvas.toBlob(v=>v?res(v):rej(Error("PDF gagal dibuat.")),"image/jpeg",0.93));
    pages.push({jpeg:new Uint8Array(await blob.arrayBuffer()),w:canvas.width,h:canvas.height});
    if(pages.length>180)throw Error("PDF terlalu panjang. Sempitkan periode atau gunakan CSV.");
  }
  async function newPage(){
    await finish();started=true;rect(0,0,W,H,"#ffffff");rect(0,0,W,6,"#166c58");
    text("MONITORING SANTRI  ·  MINHAJUS SUNNAH",margin,22,9,true,"#1b725d");
    y=wrapped(d.judul,margin,39,inner,19,true,"#173d33")+5;
    y=wrapped(d.cakupan,margin,y,inner,10,false,"#536961")+2;
    y=wrapped("Dicetak "+print+(d.contoh?"  |  DATA CONTOH / FIKSI":""),margin,y,inner,9,false,"#536961")+4;
    if(d.catatan)y=wrapped(d.catatan,margin,y,inner,9,false,"#536961")+5;
    rect(margin,y,inner,0.7,"#d6e1dc");y+=12;
    if(y>H-120)throw Error("Judul atau cakupan laporan terlalu panjang.");
  }
  await newPage();
  for(const sec of d.bagian){
    const cols=sec.kolom.length;if(!cols)continue;
    // Wide detail tables use a record layout with readable labels and no tiny columns.
    if(cols>8){
      if(y>H-90)await newPage();
      y=wrapped(sec.judul+"  ("+sec.baris.length+" data)",margin,y,inner,13,true)+7;
      if(!sec.baris.length){text("Tidak ada data sesuai cakupan.",margin,y,10);y+=23;}
      for(let r=0;r<sec.baris.length;r++){
        const row=sec.baris[r];
        if(y>H-86)await newPage();
        rect(margin,y,inner,20,"#e7f3ed");text(sec.judul+" · "+(r+1),margin+7,y+5,10,true,"#16634f");y+=24;
        for(let j=0;j<cols;j++){
          font(10);const labelW=150,lines=splitText(ctx,teksSel(row[j]),inner-labelW-12);
          for(let k=0;k<lines.length;k++){
            if(y>H-48){await newPage();text(sec.judul+" · "+(r+1)+" (lanjutan)",margin,y,11,true);y+=18;}
            if(k===0)text(sec.kolom[j],margin+5,y,9,true,"#47665b");
            text(lines[k],margin+labelW,y,10);y+=14;
          }
          y+=3;
        }
        rect(margin,y,inner,.65,"#dce5e1");y+=10;
      }
    } else {
      const weights=sec.kolom.map(k=>/catatan|keterangan|deskripsi|alasan|santri|judul|tindakan|keluhan|pengisi|pengaju|wali|lokasi/i.test(k)?1.8:1);
      const sum=weights.reduce((a,b)=>a+b,0),widths=weights.map(v=>inner*v/sum);
      const xs=widths.map((_,i)=>margin+widths.slice(0,i).reduce((a,b)=>a+b,0));
      const title=()=>{y=wrapped(sec.judul+"  ("+sec.baris.length+" data)",margin,y,inner,13,true)+7;};
      function header(){
        font(9,true);const lines=sec.kolom.map((k,i)=>splitText(ctx,k,widths[i]-12));const h=Math.max(...lines.map(l=>l.length))*12+12;
        rect(margin,y,inner,h,"#17634f");lines.forEach((l,i)=>l.forEach((s,j)=>text(s,xs[i]+6,y+6+j*12,9,true,"#ffffff")));y+=h;
      }
      if(y>H-105)await newPage();title();header();
      if(!sec.baris.length){text("Tidak ada data sesuai cakupan.",margin+6,y+7,10);y+=28;}
      for(let i=0;i<sec.baris.length;i++){
        const row=sec.baris[i];font(10);const lines=widths.map((w,j)=>splitText(ctx,teksSel(row[j]),w-12));
        const n=Math.max(...lines.map(l=>l.length));let offset=0;
        while(offset<n){
          if(y>H-61){await newPage();title();header();}
          const count=Math.min(n-offset,Math.max(1,Math.floor((H-42-y-10)/14)));
          const rh=count*14+10;rect(margin,y,inner,rh,i%2?"#f4f8f6":"#ffffff");
          lines.forEach((l,j)=>l.slice(offset,offset+count).forEach((s,k)=>text(s,xs[j]+6,y+5+k*14,10)));
          rect(margin,y+rh-0.5,inner,.5,"#dce5e1");y+=rh;offset+=count;
        }
      }
      y+=14;
    }
  }
  await finish();return pdfDariGambar(pages,W,H);
}
