'use client';
import {useState} from 'react';
import type {Service} from '@/lib/discovery';

export function HomeServiceSearch({services}:{services:Service[]}){
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('');
  return <form className="market-match" action="/professionals">
    <label><span className="market-sr">Service</span><input list="home-service-options" placeholder="What service do you need?" value={query} onChange={e=>{setQuery(e.target.value);setSelected(services.find(s=>s.title===e.target.value)?.id||'');}} required maxLength={150}/></label>
    <datalist id="home-service-options">{services.map(s=><option key={s.id} value={s.title}/>)}</datalist>
    <input type="hidden" name={selected?'service':'q'} value={selected||query}/>
    <button type="submit">Find a professional</button>
  </form>;
}
