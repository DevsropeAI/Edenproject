'use client';

import {useRef,useState} from 'react';
import styles from './project-photo-gallery.module.css';

type Photo={src:string;alt?:string};

export function ProjectPhotoGallery({photos,title}:{photos:Photo[];title:string}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const [saveNotice,setSaveNotice]=useState(false);

  function open(i:number){
    setIndex(i);
    dialog.current?.showModal();
  }

  return <>
    <div className={styles.grid}>
      {photos.map((photo,i)=><div key={`${photo.src}-${i}`} className={styles.tile}>
        <button type="button" className={styles.imageButton} onClick={()=>open(i)} aria-label={`View photo ${i+1}`}>
          <img src={photo.src} alt={photo.alt||`${title} photo ${i+1}`} loading={i<2?'eager':'lazy'}/>
        </button>
        <button type="button" className={styles.heart} aria-label="Save photo" onClick={()=>setSaveNotice(true)}>♡</button>
      </div>)}
    </div>
    {saveNotice&&<div className={styles.notice} role="status">
      Saving photos will be available when customer accounts are enabled.
      <button type="button" onClick={()=>setSaveNotice(false)} aria-label="Dismiss">×</button>
    </div>}
    <dialog ref={dialog} className={styles.viewer} onKeyDown={event=>{
      if(event.key==='ArrowLeft')setIndex(i=>(i-1+photos.length)%photos.length);
      if(event.key==='ArrowRight')setIndex(i=>(i+1)%photos.length);
    }}>
      <button className={styles.viewerClose} type="button" aria-label="Close photo" onClick={()=>dialog.current?.close()}>×</button>
      {photos[index]&&<img src={photos[index].src} alt={`${title} photo ${index+1}`}/>}
      {photos.length>1&&<div className={styles.navigation}>
        <button type="button" onClick={()=>setIndex(i=>(i-1+photos.length)%photos.length)} aria-label="Previous photo">‹</button>
        <span>{index+1} / {photos.length}</span>
        <button type="button" onClick={()=>setIndex(i=>(i+1)%photos.length)} aria-label="Next photo">›</button>
      </div>}
    </dialog>
  </>;
}