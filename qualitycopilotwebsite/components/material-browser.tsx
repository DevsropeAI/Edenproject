'use client';

import {useState} from 'react';
import Link from 'next/link';
import type {Material} from '@/lib/materials';
import './material-browser.css';

export function MaterialBrowser({materials,supplier=''}:{
  materials:Material[];
  supplier?:string;
}){
  const [query,setQuery]=useState('');
  const [searching,setSearching]=useState(false);
  const groups=new Map<string,Material[]>();

  for(const item of materials){
    const key=item.brand.trim().toLowerCase();
    if(!key)continue;
    groups.set(key,[...(groups.get(key)??[]),item]);
  }

  const brands=[...groups.values()].sort((a,b)=>
    a[0].brand.localeCompare(b[0].brand)
  );

  const matches=brands.filter(items=>items.some(item=>
    [item.brand,item.name,item.category,item.supplier]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase())
  ));

  function brandUrl(brand:string){
    const params=new URLSearchParams({brand});
    if(supplier)params.set('supplier',supplier);
    return '/shop?'+params.toString();
  }

  const images=materials.filter(item=>
    /^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(item.imageUrl)
  );

  const unique=[...new Map(images.map(item=>[item.imageUrl,item])).values()];
  const preview=Array.from({length:Math.min(4,unique.length)},(_,i)=>
    unique[Math.floor(i*unique.length/Math.min(4,unique.length))]
  );

  return <div className="qc-material-browser">
    <div className="qc-material-search">
      <input
        type="search"
        placeholder="Search brands or materials"
        aria-label="Search brands or materials"
        value={query}
        onFocus={()=>setSearching(true)}
        onChange={event=>{setQuery(event.target.value);setSearching(true);}}
        onKeyDown={event=>{if(event.key==='Escape')setSearching(false);}}
      />
      {searching&&<div className="qc-brand-dropdown">
        <button type="button" onClick={()=>setSearching(false)}>Close ×</button>
        {matches.map(items=><Link
          key={items[0].brand.toLowerCase()}
          href={brandUrl(items[0].brand)}
        >
          <span>{items[0].brand}<small>{items.length} materials</small></span>
          <span aria-hidden="true">›</span>
        </Link>)}
        {!matches.length&&<p>No matching brands.</p>}
      </div>}
    </div>
    {!searching&&preview.length>0&&<>
      <p className="qc-material-eyebrow">Ideas for you</p>
      <h3>Discover materials</h3>
      <div className="qc-material-preview">
        {preview.map(item=><Link
          key={item.id}
          href={brandUrl(item.brand)}
          aria-label={'Explore '+item.brand}
        >
          <img src={item.imageUrl.slice(4)} alt={item.name} loading="lazy"/>
        </Link>)}
      </div>
    </>}
  </div>;
}