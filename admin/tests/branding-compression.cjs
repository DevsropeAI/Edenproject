const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('../../qualitycopilotwebsite/node_modules/@playwright/test');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  try{
    const page=await browser.newPage();
    const code=fs.readFileSync(path.join(__dirname,'../app/contractors/[id]/project-image-compression.js'),'utf8').replace("'use client';",'').replace('export async function','async function');
    await page.addScriptTag({content:code});
    const result=await page.evaluate(async()=>{
      const canvas=document.createElement('canvas');canvas.width=3200;canvas.height=2400;
      const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,3200,2400);ctx.fillStyle='black';ctx.font='100px sans-serif';ctx.fillText('Winter savings flyer',100,250);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const input=new File([blob],'flyer.png',{type:'image/png'});
      const file=await compressProjectImage(input,{maxDimension:2400,maxBytes:650*1024});
      const image=await createImageBitmap(file);
      let rejected=false;try{await compressProjectImage(new File(['%PDF-1.4'],'flyer.pdf',{type:'application/pdf'}));}catch{rejected=true;}
      return {size:file.size,type:file.type,width:image.width,height:image.height,rejected};
    });
    assert.ok(result.size<=650*1024);assert.equal(result.type,'image/webp');assert.equal(result.width,2400);assert.equal(result.height,1800);assert.ok(result.rejected);
    console.log('PASS: flyer compression, dimensions, WebP encoding and PDF exclusion.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
