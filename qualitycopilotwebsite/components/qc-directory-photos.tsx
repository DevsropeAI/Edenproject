'use client';

import Link from 'next/link';
import {useRef,useState} from 'react';

export function QcDirectoryPhotos({
 images,profile,name,hasLogo
}:{
 images:string[];
 profile:string;
 name:string;
 hasLogo:boolean;
}){
 const rail=useRef<HTMLDivElement>(null);
 const [index,setIndex]=useState(0);

 function move(next:number){
  const element=rail.current;
  if(!element)return;
  element.scrollTo({
   left:element.clientWidth*next,
   behavior:'smooth'
  });
 }

 return <div className="qc-directory-visual">
  {images.length>0?
   <div ref={rail} className="mobile-pro-photos"
    aria-label={name+' photos'}
    onScroll={event=>{
     const el=event.currentTarget;
     if(el.clientWidth)setIndex(Math.min(images.length-1,Math.round(el.scrollLeft/el.clientWidth)));
    }}>
    {images.map((image,i)=>
     <Link key={image} href={profile}
      aria-label={'Open '+name+', photo '+(i+1)}>
      <img src={image} alt="" loading="lazy"/>
     </Link>
    )}
   </div>:
   <div className="qc-directory-empty-photo"/>
  }
  {images.length>1&&<>
   <button type="button" className="qc-directory-arrow prev"
    aria-label="Previous photo" disabled={index===0}
    onClick={()=>move(index-1)}>‹</button>
   <button type="button" className="qc-directory-arrow next"
    aria-label="Next photo" disabled={index===images.length-1}
    onClick={()=>move(index+1)}>›</button>
   <div className="qc-directory-dots">
    {images.map((image,i)=>
     <button key={image} type="button"
      className={i===index?'active':''}
      aria-label={'Photo '+(i+1)}
      aria-current={i===index}
      onClick={()=>move(i)}/>
    )}
   </div>
  </>}
  <Link className="qc-directory-logo" href={profile}
   aria-label={'Open '+name+' profile'}>
   {hasLogo?
    <img src={profile+'/logo'} alt="" loading="lazy"/>:
    <span>{name.slice(0,1).toUpperCase()}</span>}
  </Link>
 </div>;
}
