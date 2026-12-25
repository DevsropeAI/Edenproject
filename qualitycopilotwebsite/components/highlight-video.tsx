'use client';

import {useState} from 'react';

type Props={
  title:string;
  thumbnail:string;
  source:string;
  kind:'file'|'youtube'|'drive'|'external';
};

export function HighlightVideo({title,thumbnail,source,kind}:Props){
  const [playing,setPlaying]=useState(false);

  return <div className="qc-highlight-video">
    {!playing?<button type="button" className="qc-highlight-poster" onClick={()=>setPlaying(true)} aria-label={'Play '+title}>
      {thumbnail&&<img src={thumbnail} alt="" onError={event=>{event.currentTarget.style.visibility='hidden';}}/>}
      <span className="qc-highlight-shade"/>
      <span className="qc-highlight-content">
        <span className="qc-highlight-play">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 3v18l15-9z"/></svg>
        </span>
        <span>Watch my Highlight Video</span>
      </span>
    </button>:kind==='file'?
      <video src={source} controls autoPlay playsInline/>:
      kind==='external'?
      <a href={source} target="_blank" rel="noopener noreferrer" className="qc-highlight-external">Open video ↗</a>:
      <iframe src={source} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
    }
    {playing&&<button className="qc-highlight-close" type="button" onClick={()=>setPlaying(false)} aria-label="Close video">×</button>}
  </div>;
}