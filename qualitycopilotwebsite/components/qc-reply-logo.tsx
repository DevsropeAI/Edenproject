'use client';

import {useState} from 'react';

export function QcReplyLogo({slug,name}:{
  slug:string;
  name:string;
}){
  const [failed,setFailed]=useState(false);

  return <span className="qc-reply-avatar">
    {failed
      ? name.slice(0,1).toUpperCase()
      : <img
          src={`/${encodeURIComponent(slug)}/logo`}
          alt=""
          loading="lazy"
          onError={()=>setFailed(true)}
        />}
  </span>;
}