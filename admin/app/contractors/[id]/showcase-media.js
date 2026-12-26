'use client';

import {useState} from 'react';
import {compressProjectImage} from './project-image-compression';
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
      title:item.photoTitle??'',
      url:mediaUrl(contractorId,item.id)
    }));
}

function encode(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadShowcaseFile({request,item,ownerType,ownerId=null,replacementId=null,keepExistingLogo=false}){
  const projectPhoto=ownerType==='project_image'||ownerType==='project_cover'||ownerType==='cover_photo';
  if(projectPhoto&&!item.compressedProjectFile){
    item.compressedProjectFile=await compressProjectImage(item.file);
  }
  const data=await encode(projectPhoto?item.compressedProjectFile:item.file);
  const chunkLength=240000;
  const count=Math.ceil(data.length/chunkLength);
  item.uploadId??=crypto.randomUUID();
  let result;
  for(let index=0;index<count;index++){
    result=await request('uploadPart',null,{
      ownerType,ownerId,replacementId,uploadId:item.uploadId,index,count,
      ...(keepExistingLogo?{keepExistingLogo:true}:{}),
      ...(item.importTitle?{photoTitle:item.importTitle}:{}),
      data:data.slice(index*chunkLength,(index+1)*chunkLength)
    });
  }
  return result;
}

// Keep successful uploads linked to the draft so a retry resumes the gallery.
export async function commitMedia({request,contractorId,ownerType,ownerId,original,items,single,photoTitles=false,onProgress}){
  const ids=[];
  const removed=original.filter(id=>!items.some(item=>item.id===id||item.replacementId===id));
  const pending=items.filter(item=>!item.id).length;
  let done=0;
  for(const item of items){
    if(!item.id){
      onProgress?.('Uploading file '+(++done)+' of '+pending+'...');
      let result;
      item.replacementId??=removed.shift();
      try{
        result=await uploadShowcaseFile({request,item,ownerType,ownerId,replacementId:item.replacementId});
        if(!result?.id)throw Error('The server did not confirm the file was saved.');
      }
      catch(error){throw Error('Could not upload '+item.file.name+'. '+(error.message||'Try saving again.'));}
      item.id=result.id;
      URL.revokeObjectURL(item.url);
      item.url=mediaUrl(contractorId,item.id);
      delete item.file;
      delete item.compressedProjectFile;
    }
    ids.push(item.id);
  }
  if(!single||!items.length){
    for(const id of removed)await request('deleteMedia',id);
  }
  if((photoTitles&&ids.length)||(!single&&ids.length>1)){
    await request('reorder',null,{
      kind:'media',ownerType,ownerId,ids,
      ...(photoTitles?{photoTitles:items.map(item=>item.title??'')}:{})
    });
  }
}

export function MediaField({
  label,hint,kind='image',single=false,items,onChange,disabled,
  removable=true,onError,max=50,photoTitles=false,compressImages=false
}){
  const rule=rules[kind];

  function add(event){
    const files=Array.from(event.target.files??[]);
    event.target.value='';
    if(!files.length)return;
    if(files.some(file=>!rule.types.includes(file.type)||!file.size||
      (!((photoTitles||compressImages)&&kind==='image')&&file.size>rule.max))){
      onError?.((photoTitles||compressImages)&&kind==='image'?'Choose a valid JPEG, PNG or WebP photo.':rule.error);
      return;
    }
    if(!single&&items.length+files.length>max){
      onError?.('Maximum '+max+' files in this gallery.');
      return;
    }
    const added=files.map(file=>({
      key:nextKey(),file,kind,url:URL.createObjectURL(file)
    }));
    if(single){
      items.forEach(item=>{if(item.file)URL.revokeObjectURL(item.url);});
      onChange(added.slice(0,1));
    }else{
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
              :<img src={item.file?item.url:item.url+'&preview=1'} alt={label+' '+(index+1)} loading="lazy"/>}
            {item.file&&<span className={ui.badge}>New · not saved</span>}
            {false&&photoTitles&&<label className={ui.photoTitle}>
              Photo title (optional)
              <input type="text" value={item.title??''} maxLength={160}
                aria-label={'Title for '+label+' '+(index+1)}
                onChange={event=>onChange(items.map((photo,i)=>i===index?{...photo,title:event.target.value}:photo))}/>
            </label>}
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
            <small>{kind==='video'?'MP4, MOV or WebM · 10 MB':(photoTitles||compressImages)?'JPEG, PNG or WebP · Automatically optimized on save':'JPEG, PNG or WebP · 2 MB'}{!single&&' · Select multiple files'}</small>
            <input type="file" accept={rule.accept} multiple={!single} onChange={add}/>
          </label>
        )}
      </div>
    </fieldset>
  );
}

export function CoverSettings({mode,onModeChange,items,onChange,disabled,onError}){
  const selected=mode==='photo'?'photo':'slider';

  function selectStatic(key){
    const index=items.findIndex(item=>item.key===key);
    if(index<1)return;
    const next=[...items];
    const [chosen]=next.splice(index,1);
    onChange([chosen,...next]);
  }

  return (
    <div style={{display:'grid',gap:14}}>
      <label>
        <strong>Cover display type</strong>
        <select
          value={selected}
          disabled={disabled}
          onChange={event=>onModeChange(event.target.value)}
          style={{display:'block',width:'100%',marginTop:8,padding:10}}
        >
          <option value="photo">Default - Cover Photo + Existing Logo Layout</option>
          <option value="slider">Photo Slider + Centered Logo</option>
        </select>
      </label>

      {selected==='photo'&&items.length>0&&(
        <label>
          Select static cover photo
          <select
            value={items[0].key}
            disabled={disabled}
            onChange={event=>selectStatic(event.target.value)}
            style={{display:'block',width:'100%',marginTop:8,padding:10}}
          >
            {items.map((item,index)=>(
              <option key={item.key} value={item.key}>
                Photo {index+1}
              </option>
            ))}
          </select>
        </label>
      )}

      <MediaField
        label={selected==='photo'?'Cover photo library':'Cover slider images'}
        compressImages
        hint={selected==='photo'
          ?'Only the first selected photo is displayed. Other images are preserved for the slider.'
          :'Upload multiple images. Photos are automatically compressed. The slider rotates every 5 seconds with a stationary centered logo below it.'}
        items={items}
        onChange={onChange}
        disabled={disabled}
        onError={onError}
      />
    </div>
  );
}

export function Carousel({items,label}){
  const [index,setIndex]=useState(0);
  if(!items.length)return null;
  const current=Math.min(index,items.length-1);
  const go=delta=>setIndex((current+delta+items.length)%items.length);
  return (
    <div className={ui.carousel} aria-roledescription="carousel" aria-label={label}>
      <img src={items[current].file?items[current].url:items[current].url+'&preview=1'} alt={label+' '+(current+1)+' of '+items.length}/>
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
