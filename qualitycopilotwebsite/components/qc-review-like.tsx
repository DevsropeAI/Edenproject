'use client';

import {useEffect,useRef,useState} from 'react';
import {QcReviewSignin} from './qc-review-signin';

export function QcReviewLike({
  slug,id,initialCount=0
}:{
  slug:string;
  id:string;
  initialCount?:number;
}){
  const revision=useRef(0);
  const [count,setCount]=useState(initialCount);
  const [liked,setLiked]=useState(false);
  const [busy,setBusy]=useState(false);
  const [signin,setSignin]=useState(false);
  const [error,setError]=useState('');

  const endpoint='/api/review-like?'+
    new URLSearchParams({slug,id}).toString();

  useEffect(()=>{
    const controller=new AbortController();
    const current=revision.current;

    fetch(endpoint,{
      cache:'no-store',
      signal:controller.signal
    }).then(async response=>{
      if(!response.ok)return;

      const data=await response.json();

      if(controller.signal.aborted||current!==revision.current)return;

      if(typeof data.likeCount==='number'){
        setCount(data.likeCount);
      }

      if(typeof data.liked==='boolean'){
        setLiked(data.liked);
      }
    }).catch(()=>{});

    return ()=>controller.abort();
  },[endpoint]);

  async function update(nextLiked=!liked){
    if(busy)return;

    revision.current++;
    setBusy(true);
    setError('');

    try{
      const response=await fetch(endpoint,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({liked:nextLiked})
      });

      if(response.status===401){
        setSignin(true);
        return;
      }

      const result=await response.json();

      if(!response.ok){
        throw Error(result.message||'Unable to update like.');
      }

      if(typeof result.likeCount==='number'){
        setCount(result.likeCount);
      }

      if(typeof result.liked==='boolean'){
        setLiked(result.liked);
      }
    }catch(error){
      setError(error instanceof Error?
        error.message:'Please try again.');
    }finally{
      setBusy(false);
    }
  }

  return <div className="qc-review-like">
    <button
      type="button"
      aria-pressed={liked}
      disabled={busy}
      onClick={()=>void update()}
    >
      <svg width="19" height="19"
        viewBox="0 0 24 24"
        fill={liked?'currentColor':'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true">
        <path d="M7 10v11H3V10h4Zm0 0 5-8c3 0 3 3 2 7h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7"/>
      </svg>
      <span>{liked?'Liked':'Like'}{count>0?' ('+count+')':''}</span>
    </button>

    {error&&<small role="alert">{error}</small>}

    {signin&&<div className="qc-like-signin">
      <QcReviewSignin onSignedIn={()=>{
        setSignin(false);
        void update(true);
      }}/>
      <button type="button" onClick={()=>setSignin(false)}>
        Cancel
      </button>
    </div>}
  </div>;
}