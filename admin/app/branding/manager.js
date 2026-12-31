'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveSiteAsset} from './actions';
import {compressProjectImage} from '../contractors/[id]/project-image-compression';
import './gallery.css';
const encode=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('Could not read file.'));r.readAsDataURL(file);});
const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.round(n/1024)+' KB';
export default function BrandingManager({data}){
  const router=useRouter(),[assets,setAssets]=useState(data),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[selected,setSelected]=useState([]),[viewer,setViewer]=useState(null);
  const dialog=useRef(null),filesInput=useRef(null),previewUrls=useRef([]);
  useEffect(()=>setAssets(data),[data]);
  useEffect(()=>()=>previewUrls.current.forEach(url=>URL.revokeObjectURL(url)),[]);
  useEffect(()=>{if(viewer&&!dialog.current?.open)dialog.current?.showModal();},[viewer]);
  const items=[assets.logo,...assets.flyers].filter(Boolean);
  function saved(asset){setAssets(old=>asset.kind==='logo'?{...old,logo:asset}:{...old,flyers:[asset,...old.flyers.filter(f=>f.id!==asset.id)]});}
  function choose(files){setSelected(Array.from(files).map(file=>{const url=file.type.startsWith('image/')?URL.createObjectURL(file):null;if(url)previewUrls.current.push(url);return {file,url};}));}
  async function upload(e){
    e.preventDefault();const form=e.currentTarget,f=new FormData(form),kind=f.get('kind'),files=kind==='flyer'?selected.map(s=>s.file):Array.from(f.getAll('files'));let done=0;
    setBusy(true);setMessage('');
    try{
      if(!files.length||!files[0].size)throw Error('Choose a file first.');
      for(const original of files){
        if(original.size>30*1048576)throw Error('Image input limit is 30 MB.');
        setMessage(`Optimizing and uploading ${done+1}/${files.length}: ${original.name}`);
        const image=original.type.startsWith('image/');
        if(!image&&original.size>10*1048576)throw Error('PDF limit is 10 MB.');
        const file=image?await compressProjectImage(original,{maxDimension:kind==='logo'?1200:2400,maxBytes:kind==='logo'?250*1024:650*1024}):original;
        const response=await fetch('/branding/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,title:f.get('title')||original.name,contractorSlug:f.get('slug')||'',active:kind==='logo',data:await encode(file)})});
        const result=await response.json().catch(()=>null);
        if(!response.ok)throw Error(response.status===413?'Server upload limit reached. Admin Nginx client_max_body_size must be 20m.':result?.message||`Upload failed (HTTP ${response.status}). Please check Admin server logs.`);
        if(!result?.asset?.id)throw Error('Server did not confirm the saved file. Refresh the gallery before retrying.');
        saved(result.asset);done++;
      }
      form.reset();if(kind==='flyer')setSelected([]);
      setMessage(`${done} file(s) saved. Flyers are drafts until you click Publish.`);router.refresh();
    }catch(error){setMessage(`${done?done+' file(s) saved. ':''}${error.message}`);}finally{setBusy(false);}
  }
  async function toggle(item){setBusy(true);try{const r=await saveSiteAsset(item.id,{title:item.title,active:!item.active,contractorSlug:item.contractorSlug});if(!r.ok)throw Error(r.message);saved(r.asset);setMessage(item.active?'Hidden from website.':'Published on website.');router.refresh();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  return <div className="asset-manager">
    <div className="asset-intro"><h2>Your media library</h2><p>Upload, preview and publish website logos and flyers.</p></div>
    <div className="asset-uploads">{['logo','flyer'].map(kind=><section key={kind} className="asset-upload-card"><h2>{kind==='logo'?'Website logo':'Upload flyers'}</h2><form onSubmit={upload}><fieldset disabled={busy}>
      <input type="hidden" name="kind" value={kind}/><label>Title (optional)<input name="title" maxLength={180}/></label>
      {kind==='flyer'&&<label>Contractor profile slug (empty = homepage)<input name="slug" placeholder="ak-home-star-builders" pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>}
      <label className="asset-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(kind==='flyer'&&!busy)choose(e.dataTransfer.files);}}><strong>{kind==='flyer'?'Drop flyers here or choose files':'Choose logo'}</strong><span>Images automatically optimized · {kind==='flyer'?'PDF up to 10 MB; images up to 30 MB':'Images up to 30 MB'}</span><input ref={kind==='flyer'?filesInput:null} type="file" name="files" required={kind==='logo'} multiple={kind==='flyer'} accept={kind==='logo'?'image/jpeg,image/png,image/webp':'.pdf,image/jpeg,image/png,image/webp'} onChange={kind==='flyer'?e=>choose(e.target.files):undefined}/></label>
      {kind==='flyer'&&selected.length>0&&<div className="asset-selected">{selected.map((s,i)=><div key={i}>{s.url?<button type="button" onClick={()=>setViewer({title:s.file.name,src:s.url})}><img src={s.url} alt={s.file.name}/></button>:<span>PDF</span>}<small>{s.file.name} · {size(s.file.size)}</small><button type="button" onClick={()=>setSelected(old=>old.filter((_,n)=>n!==i))}>Remove</button></div>)}</div>}
      <button className="button-primary">{busy?'Uploading…':kind==='logo'?'Save logo':`Upload${selected.length?' '+selected.length:''} flyers`}</button>
    </fieldset></form></section>)}</div>
    <p className="asset-status" role="status" aria-live="polite">{message}</p>
    <div className="asset-library-heading"><h2>Current assets <span>({items.length})</span></h2><button disabled={busy} onClick={()=>router.refresh()}>Refresh</button></div>
    {!items.length&&<p className="asset-empty">Your saved flyers and logo will appear here. Choose files above to get started.</p>}
    <div className="asset-grid">{items.map(item=><article key={item.id} className="asset-card"><button className="asset-thumbnail" onClick={()=>setViewer({...item,src:'/branding/file/'+item.id})} aria-label={'Preview '+item.title}>{item.mimeType?.startsWith('image/')?<img src={'/branding/file/'+item.id} alt={item.title} loading="lazy"/>:<span>PDF document<br/>Open preview</span>}</button><div className="asset-card-details"><span className={'asset-badge '+(item.active?'published':'')}>{item.active?'Published':'Draft'}</span><h3>{item.title}</h3><p>{item.contractorSlug||'Website homepage'}</p><button disabled={busy} onClick={()=>toggle(item)}>{item.active?'Hide':'Publish'}</button>{' '}<a href={'/branding/file/'+item.id} target="_blank" rel="noreferrer">Open file ↗</a></div></article>)}</div>
    <dialog ref={dialog} className="asset-viewer" onClose={()=>setViewer(null)} onClick={e=>{if(e.target===e.currentTarget)dialog.current.close();}}>{viewer&&<><header><strong>{viewer.title}</strong><button autoFocus aria-label="Close preview" onClick={()=>dialog.current.close()}>✕ Close</button></header>{viewer.mimeType==='application/pdf'?<div className="asset-pdf"><p>PDF document</p><a href={viewer.src} target="_blank" rel="noreferrer">Open / download PDF ↗</a></div>:<div className="asset-viewer-image"><img src={viewer.src} alt={viewer.title}/></div>}<p>Scroll to see the full image. Press Esc to close.</p></>}</dialog>
  </div>;
}
