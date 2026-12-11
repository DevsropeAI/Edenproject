'use client';

import {useState} from 'react';
import ui from './showcase.module.css';

const rules={
  image:{
    types:['image/jpeg','image/png','image/webp'],
    max:2*1024*1024,
    accept:'image/jpeg,image/png,image/webp',
    error:'Use JPEG, PNG or WebP images up to 2 MB each.'
  },
  video:{
    types:['video/mp4','video/quicktime','video/webm'],
    max:10*1024*1024,
    accept:'video/mp4,video/quicktime,video/webm',
    error:'Use MP4, MOV or WebM videos up to 10 MB each.'
  }
};

let sequence=0;
const nextKey=()=>'new-'+(++sequence);

export const mediaUrl=(contractorId,id)=>
  '/contractors/'+contractorId+'/media?id='+encodeURIComponent(id);

// Draft items: saved files carry an id; new files carry the File and a
// local object URL so admins can preview before saving.
export function existingItems(contractorId,media,ownerType,ownerId=null){
  return media
    .filter(item=>item.ownerType===ownerType&&(item.ownerId??null)===ownerId)
    .sort((a,b)=>a.sortOrder-b.sortOrder)
    .map(item=>({
      key:item.id,id:item.id,kind:item.mediaType,
      url:mediaUrl(contractorId,item.id)
    }));
}

export function encode(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
    reader.readAsDataURL(file);
  });
}

// Applies a draft to the server: removes deleted files, uploads new ones in
// order, then saves the final order. Uploaded items are updated in place so a
// retry after a failure never uploads the same file twice.
export async function commitMedia({request,ownerType,ownerId,original,items,single,onProgress}){
  for(const id of original){
    if(!items.some(item=>item.id===id))await request('deleteMedia',id);
  }
  const ids=[];
  const pending=items.filter(item=>!item.id).length;
  let done=0;
  for(const item of items){
    if(!item.id){
      onProgress?.('Uploading file '+(++done)+' of '+pending+'...');
      const result=await request('uploadMedia',null,{
        ownerType,ownerId,data:await encode(item.file)
      });
      item.id=result.id;
      delete item.file;
    }
    ids.push(item.id);
  }
  if(!single&&ids.length>1){
    await request('reorder',null,{kind:'media',ownerType,ownerId,ids});
  }
}

export function MediaField({
  label,hint,kind='image',single=false,items,onChange,disabled,
  removable=true,onError,max=50
}){
  const rule=rules[kind];

  function add(event){
    const files=Array.from(event.target.files??[]);
    event.target.value='';
    if(!files.length)return;
    if(files.some(file=>!rule.types.includes(file.type)||!file.size||file.size>rule.max)){
      onError?.(rule.error);
      return;
    }
    const added=files.map(file=>({
      key:nextKey(),file,kind,url:URL.createObjectURL(file)
    }));
    if(single){
      items.forEach(item=>{if(item.file)URL.revokeObjectURL(item.url);});
      onChange(added.slice(0,1));
    }else{
      if(items.length+added.length>max){
        onError?.('Maximum '+max+' files in this gallery.');
        return;
      }
      onChange([...items,...added]);
    }
  }

  function remove(index){
    const item=items[index];
    if(item.file)URL.revokeObjectURL(item.url);
    onChange(items.filter((_,i)=>i!==index));
  }

  function move(index,delta){
    const target=index+delta;
    if(target<0||target>=items.length)return;
    const next=[...items];
    [next[index],next[target]]=[next[target],next[index]];
    onChange(next);
  }

  return (
    <fieldset className={ui.mediaField} disabled={disabled}>
      <legend>{label}</legend>
      {hint&&<small className={ui.hint}>{hint}</small>}
      <div className={single?ui.mediaSingle:ui.mediaGrid}>
        {items.map((item,index)=>(
          <figure key={item.key} className={ui.mediaTile}>
            {item.kind==='video'
              ?<video src={item.url} controls preload="metadata"/>
              :<img src={item.url} alt={label+' '+(index+1)} loading="lazy"/>}
            {item.file&&<span className={ui.badge}>New · not saved</span>}
            <figcaption>
              {!single&&items.length>1&&<>
                <button type="button" aria-label="Move earlier" disabled={index===0} onClick={()=>move(index,-1)}>←</button>
                <button type="button" aria-label="Move later" disabled={index===items.length-1} onClick={()=>move(index,1)}>→</button>
              </>}
              {removable&&<button type="button" onClick={()=>remove(index)}>Remove</button>}
            </figcaption>
          </figure>
        ))}
        {(
          <label className={ui.uploadTile}>
            <strong>+</strong>
            <span>{single&&items.length?'Replace':(single?'Choose ':'Add ')+(kind==='video'?'video':'image')+(single?'':'s')}</span>
            <small>{kind==='video'?'MP4, MOV or WebM · 10 MB':'JPEG, PNG or WebP · 2 MB'}</small>
            <input type="file" accept={rule.accept} multiple={!single} onChange={add}/>
          </label>
        )}
      </div>
    </fieldset>
  );
}

export function Carousel({items,label}){
  const [index,setIndex]=useState(0);
  if(!items.length)return null;
  const current=Math.min(index,items.length-1);
  const go=delta=>setIndex((current+delta+items.length)%items.length);
  return (
    <div className={ui.carousel} aria-roledescription="carousel" aria-label={label}>
      <img src={items[current].url} alt={label+' '+(current+1)+' of '+items.length}/>
      {items.length>1&&<>
        <button type="button" className={ui.carouselPrev} aria-label="Previous cover photo" onClick={()=>go(-1)}>‹</button>
        <button type="button" className={ui.carouselNext} aria-label="Next cover photo" onClick={()=>go(1)}>›</button>
        <div className={ui.dots}>
          {items.map((item,i)=>(
            <button key={item.key} type="button" aria-label={'Show cover photo '+(i+1)}
              aria-current={i===current} onClick={()=>setIndex(i)}/>
          ))}
        </div>
      </>}
    </div>
  );
}
