'use client';

import {useState} from 'react';
import {uploadShowcaseFile} from './showcase-media';
import {imageImportId,importId,portfolioZipLimitMb,readShowcaseZip} from './showcase-zip';
import ui from './showcase.module.css';

export default function ShowcaseImport({contractorId,data,request,refreshImportedMedia,run,busy,setError,setMessage}){
  const [batch,setBatch]=useState(null);
  const [targets,setTargets]=useState({});
  const [reading,setReading]=useState(false);
  const addOnlyRequest=(action,id,body)=>request(action,id,{...body,addOnly:true});

  async function select(event){
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file)return;
    setBatch(null);
    setError('');
    setMessage('');
    setReading(true);
    try{
      const next=await readShowcaseZip(file);
      setTargets(Object.fromEntries([...next.projects,...next.ideabooks].map(gallery=>[
        gallery.key,data[gallery.type].find(existing=>existing.name.trim().toLowerCase()===gallery.name.toLowerCase())?.id??''
      ])));
      setBatch(next);
    }catch(error){
      setError(error.message||'Could not read this ZIP.');
    }finally{
      setReading(false);
    }
  }

  async function apply(){
    await run(async()=>{
      try{
        const current=await request('get');
        if(!current.supportsZipImport)throw Error('The backend needs the portfolio ZIP import update.');
        if(!current.supportsAddOnlyImport)throw Error('Update the backend before importing: add-only protection is required.');
        const savedMedia=new Set(current.media.map(item=>item.id));
        const galleries=[...batch.projects,...batch.ideabooks];
        const selected=galleries.map(gallery=>targets[gallery.key]).filter(Boolean);
        if(new Set(selected).size!==selected.length)throw Error('Choose a different existing gallery for each folder.');
        const planned=[];
        for(const gallery of galleries){
          const expectedId=await importId(contractorId,gallery.key);
          const existing=current[gallery.type].find(item=>item.id===(targets[gallery.key]||expectedId));
          if(targets[gallery.key]&&!existing)throw Error('The selected gallery no longer exists. Select the ZIP again.');
          const ownerId=existing?.id??expectedId;
          const ownerType=gallery.type==='projects'?'project_image':'ideabook_image';
          const files=[];
          for(const file of gallery.files){
            files.push({
              file,uploadId:await imageImportId(contractorId,ownerType,ownerId,file)
            });
          }
          const missing=[...new Map(files.filter(item=>!savedMedia.has(item.uploadId)).map(item=>[item.uploadId,item])).values()];
          const count=current.media.filter(item=>item.ownerType===ownerType&&item.ownerId===ownerId).length;
          if(count+missing.length>50)throw Error(gallery.name+' would exceed the 50-image gallery limit.');
          planned.push({gallery,existing,ownerId,ownerType,missing});
        }
        const covers=await Promise.all(batch.covers.map(async file=>({file,uploadId:await imageImportId(contractorId,'cover_photo',null,file)})));
        const newCovers=[...new Map(covers.filter(item=>!savedMedia.has(item.uploadId)).map(item=>[item.uploadId,item])).values()];
        if(current.media.filter(item=>item.ownerType==='cover_photo').length+newCovers.length>50)throw Error('The profile would exceed the 50-cover-photo limit.');
        const useLogo=batch.logo&&!current.hasLogo;
        const uploads=planned.reduce((sum,entry)=>sum+entry.missing.length,newCovers.length+Number(Boolean(useLogo)));
        let done=0;
        async function upload(item,ownerType,ownerId=null){
          setMessage('Importing image '+(++done)+' of '+uploads+'…');
          const result=await uploadShowcaseFile({request:addOnlyRequest,item,ownerType,ownerId,keepExistingLogo:ownerType==='logo'});
          if(ownerType==='logo'?!result?.saved:result?.id!==item.uploadId)throw Error('The server did not confirm '+item.file.name+'.');
        }
        if(useLogo)await upload({file:batch.logo},'logo');
        for(const item of newCovers)await upload(item,'cover_photo');
        for(const {gallery,existing,ownerId,ownerType,missing} of planned){
          if(!existing){
            const result=await addOnlyRequest('save:'+gallery.type,null,{
              name:gallery.name,importId:ownerId,
              ...(gallery.type==='projects'&&gallery.tags!==undefined?{tags:gallery.tags}:{})
            });
            if(result?.id!==ownerId)throw Error('This Admin installation needs the matching backend update for bulk imports.');
          }
          for(const item of missing)await upload(item,ownerType,ownerId);
        }
        await refreshImportedMedia();
        setBatch(null);
        setMessage(uploads?'Imported '+uploads+' images.':'These images are already in the showcase.');
      }catch(error){
        await refreshImportedMedia().catch(()=>{});
        throw error;
      }
    });
  }

  if(!data.supportsZipImport)return null;

  return <section className={ui.panel}>
    <header className={ui.panelHeader}><div>
      <h2>Import portfolio ZIP</h2>
      <p>Add-only import: existing projects, names, tags, photos and videos are kept. ZIP imports never replace or delete previous content.</p>
    </div></header>
    <fieldset disabled={busy||reading} className={ui.form}>
      <label className={ui.full}>Portfolio ZIP
        <input type="file" accept=".zip,application/zip" onChange={select}/>
        <small className={ui.hint}>JPEG, PNG and WebP. Large project photos are optimized automatically. Logo, profile covers and ideabook photos can be up to 2 MB each. ZIP and extracted content can be up to {portfolioZipLimitMb} MB.</small>
      </label>
      <details className={ui.full}>
        <summary>ZIP folder structure</summary>
<p>Project images can have any filename. Add an optional UTF-8 tags.txt inside each project folder, with one tag per line (up to 25 tags, 40 characters each). Imported photos have no automatic titles.</p>
        <p><code>logo.webp</code> · <code>Cover-photos/photo.webp</code> · <code>Projects/Project name/photo.webp</code> · <code>Projects/Project name/tags.txt</code> · <code>Ideabooks/Collection name/photo.webp</code></p>
      </details>
      {batch&&<>
        <p className={ui.full}>{batch.count} images across {batch.projects.length} projects and {batch.ideabooks.length} ideabooks. Existing galleries keep their current photos.</p>
        {[...batch.projects,...batch.ideabooks].map(gallery=><label key={gallery.key}>
          {gallery.name} · {gallery.files.length} photos
          {gallery.tags?.length>0&&<small className={ui.hint}>Tags: {gallery.tags.join(', ')}</small>}
          <select value={targets[gallery.key]} onChange={event=>setTargets({...targets,[gallery.key]:event.target.value})}>
            <option value="">Create {gallery.type==='projects'?'project':'ideabook'}</option>
            {data[gallery.type].map(item=><option key={item.id} value={item.id}>Add to {item.name}</option>)}
          </select>
        </label>)}
        <div className={ui.full}><button type="button" className="button-primary" onClick={apply}>Import ZIP</button></div>
      </>}
    </fieldset>
    {reading&&<p role="status">Reading ZIP…</p>}
  </section>;
}
