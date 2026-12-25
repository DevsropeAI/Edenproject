'use client';

import {useEffect,useState} from 'react';

export function ProfileSectionTabs({sections}:{sections:[string,string,boolean][]}){
  const [active,setActive]=useState(sections[0]?.[0]||'');

  useEffect(()=>{
    const update=()=>{
      const ids=sections.map(section=>section[0]);
      const visible=ids.map(id=>document.getElementById(id))
        .filter((element):element is HTMLElement=>Boolean(element))
        .filter(element=>element.getBoundingClientRect().top<=150)
        .sort((a,b)=>b.getBoundingClientRect().top-a.getBoundingClientRect().top);
      setActive(visible[0]?.id||ids[0]||'');
    };
    update();
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    return()=>{
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',update);
    };
  },[sections]);

  return <nav className="cp-tabs cp-responsive-tabs" aria-label="Profile sections">
    {sections.map(([id,label])=><a key={id} href={'#'+id}
      aria-current={active===id?'location':undefined}
      onClick={()=>setActive(id)}>{label}</a>)}
  </nav>;
}