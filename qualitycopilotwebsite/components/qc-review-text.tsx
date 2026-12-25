'use client';

import {useEffect,useRef,useState} from 'react';

export function QcReviewText({text}:{text:string}) {
  const ref=useRef<HTMLParagraphElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [overflow,setOverflow]=useState(false);

  useEffect(()=>{
    const element=ref.current;
    if(!element)return;

    const measure=()=>{
      if(!expanded){
        setOverflow(element.scrollHeight>element.clientHeight+2);
      }
    };

    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);

    document.fonts?.ready.then(measure);

    return ()=>observer.disconnect();
  },[text,expanded]);

  return <div className="qc-review-text">
    <p ref={ref} className={expanded?'expanded':'collapsed'}>
      {text}
    </p>
    {overflow&&<button
      type="button"
      aria-expanded={expanded}
      onClick={()=>setExpanded(value=>!value)}>
      {expanded?'Read Less':'Read More'}
      <svg width="16" height="16" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="1.8"
        aria-hidden="true">
        <path d={expanded?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}/>
      </svg>
    </button>}
  </div>;
}