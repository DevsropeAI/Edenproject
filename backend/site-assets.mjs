import {mkdir,readFile,readdir,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const validId=id=>id==='logo'||/^[a-f0-9-]{36}$/.test(id);
export function createSiteAssets({directory=process.env.QC_SITE_ASSET_DIR||join(homedir(),'QualityCopilot-private-media','site-assets')}={}){
  let queue=Promise.resolve();
  const serialize=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result;};
  async function record(id){if(!validId(id))fail(404,'Asset not found.');try{return JSON.parse(await readFile(join(directory,id+'.json'),'utf8'));}catch(e){if(e.code==='ENOENT')fail(404,'Asset not found.');throw e;}}
  async function list(admin=false){let names;try{names=await readdir(directory);}catch(e){if(e.code==='ENOENT')return {logo:null,flyers:[]};throw e;}const items=await Promise.all(names.filter(n=>/^(logo|[a-f0-9-]{36})\.json$/.test(n)).map(n=>record(n.slice(0,-5))));const visible=items.filter(a=>admin||a.active);return {logo:visible.find(a=>a.id==='logo')??null,flyers:visible.filter(a=>a.id!=='logo').sort((a,b)=>b.createdAt.localeCompare(a.createdAt))};}
  async function save(id,body){return serialize(async()=>{
    const old=id?await record(id):null;
    const kind=old?.kind||body.kind;
    if(!['logo','flyer'].includes(kind)||kind==='logo'&&id&&id!=='logo')fail(400,'Choose logo or flyer.');
    const title=body.title??old?.title??'';
    if(typeof title!=='string'||!title.trim()||title.length>180||typeof body.active!=='boolean')fail(400,'Enter a title and publication status.');
    const slug=body.contractorSlug??old?.contractorSlug??'';
    if(typeof slug!=='string'||slug&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))fail(400,'Use a valid contractor slug or leave it empty for homepage.');
    const target=kind==='logo'?'logo':id||randomUUID();
    let stored=old?.file,mime=old?.mimeType;
    if(body.data){
      if(typeof body.data!=='string'||body.data.length>14_000_000||! /^[A-Za-z0-9+/]*={0,2}$/.test(body.data))fail(400,'Invalid upload.');
      const bytes=Buffer.from(body.data,'base64'),max=kind==='logo'?2*1024*1024:10*1024*1024;
      if(!bytes.length||bytes.length>max)fail(400,kind==='logo'?'Logo must be up to 2 MB.':'Flyer must be up to 10 MB.');
      const ext=bytes.subarray(0,5).toString()==='%PDF-'?'pdf':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'jpg':bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'webp':null;
      if(!ext||kind==='logo'&&ext==='pdf')fail(400,'Use JPEG, PNG or WebP; flyers also support PDF.');
      mime={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[ext];stored=randomUUID()+'.'+ext;
      await mkdir(directory,{recursive:true,mode:0o700});await writeFile(join(directory,stored),bytes,{flag:'wx',mode:0o600});
    }
    if(!stored)fail(400,'Choose a file.');
    const value={id:target,kind,title:title.trim(),active:body.active,contractorSlug:kind==='logo'?'':slug,file:stored,mimeType:mime,createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
    const temporary=join(directory,target+'.'+randomUUID()+'.tmp');await writeFile(temporary,JSON.stringify(value),{mode:0o600});await rename(temporary,join(directory,target+'.json'));return value;
  });}
  async function file(id,admin=false){const item=await record(id);if(!admin&&!item.active)fail(404,'Asset not found.');if(!/^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/.test(item.file))fail(404,'Asset unavailable.');return {...item,bytes:await readFile(join(directory,item.file))};}
  return {list,save,file};
}
