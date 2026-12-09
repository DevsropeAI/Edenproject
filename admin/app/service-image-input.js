'use client';
import {useEffect,useState} from 'react';
export default function ServiceImageInput({imageUrl}){
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  return <div className="service-image-input">
    {(preview||imageUrl)&&<img src={preview||imageUrl} alt="Service preview"/>}
    <input type="file" name="image" accept="image/jpeg,image/png,image/webp" onChange={event=>{
      const file=event.target.files?.[0];setError('');setPreview('');
      if(!file)return;
      if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){event.target.value='';setError('Choose a JPEG, PNG or WebP under 2 MB.');return;}
      setPreview(URL.createObjectURL(file));
    }}/>
    <small>JPEG, PNG or WebP · up to 2 MB. Leave empty to keep the current picture.</small>
    {error&&<span role="alert">{error}</span>}
  </div>;
}
