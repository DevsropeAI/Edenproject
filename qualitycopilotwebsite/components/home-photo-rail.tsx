'use client';
import {useRef,type ReactNode} from 'react';
export function HomePhotoRail({children}:{children:ReactNode}){
  const rail=useRef<HTMLDivElement>(null);
  function scroll(direction:number){rail.current?.scrollBy({left:direction*rail.current.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
  return <div className="market-rail-wrap"><div ref={rail} className="market-rail">{children}</div><button className="market-rail-prev" type="button" aria-label="Previous cards" onClick={()=>scroll(-1)}>‹</button><button className="market-rail-next" type="button" aria-label="Next cards" onClick={()=>scroll(1)}>›</button></div>;
}
