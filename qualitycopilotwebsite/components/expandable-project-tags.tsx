'use client';

import {useState} from 'react';

export function ExpandableProjectTags({tags}:{tags:string[]}){
  const [expanded,setExpanded]=useState(false);
  if(!tags.length)return null;

  return <ul className="cp-project-tags" aria-label="Project tags">
    {tags.slice(0,expanded?tags.length:4).map((tag,index)=>
      <li key={`${tag}-${index}`}>{tag}</li>
    )}
    {tags.length>4&&<li className="cp-tag-toggle-item">
      <button
        type="button"
        className="cp-tag-toggle"
        aria-expanded={expanded}
        onClick={()=>setExpanded(value=>!value)}
      >
        {expanded?'Show less':'Read more'}
        <span aria-hidden="true">{expanded?'⌃':'⌄'}</span>
      </button>
    </li>}
  </ul>;
}