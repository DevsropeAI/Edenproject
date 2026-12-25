'use client';

import {useEffect,useState} from 'react';

export function ProfileHeaderActions({slug,name,website}:{slug:string;name:string;website:string}){
  const [saved,setSaved]=useState(false);
  const [notice,setNotice]=useState('');
  const key='qc-saved-professionals';

  useEffect(()=>{
    try{
      const items=JSON.parse(localStorage.getItem(key)||'[]');
      setSaved(Array.isArray(items)&&items.includes(slug));
    }catch{}
  },[slug]);

  function toggleSave(){
    try{
      const raw=JSON.parse(localStorage.getItem(key)||'[]');
      const items=new Set<string>(Array.isArray(raw)?raw:[]);
      const next=!items.has(slug);
      if(next)items.add(slug);else items.delete(slug);
      localStorage.setItem(key,JSON.stringify([...items]));
      setSaved(next);
      setNotice(next?'Saved on this device':'Removed from saved professionals');
    }catch{
      setNotice('Unable to save on this device.');
    }
  }

  async function share(){
    const url=window.location.origin+'/'+encodeURIComponent(slug);
    try{
      if(navigator.share){
        await navigator.share({title:name,url});
      }else{
        await navigator.clipboard.writeText(url);
        setNotice('Profile link copied');
      }
    }catch(error){
      if(!(error instanceof DOMException&&error.name==='AbortError')){
        setNotice('Unable to share this profile.');
      }
    }
  }

  return <div className="qc-profile-icon-actions">
    <button type="button" onClick={toggleSave} aria-pressed={saved}>
      <svg viewBox="0 0 24 24" fill={saved?'currentColor':'none'} stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 6l-1.1-1.2a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8z"/>
      </svg>
      <span>{saved?'Saved':'Save'}</span>
    </button>
    <button type="button" onClick={share}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M4 12v8h16v-8M12 3v13M7 8l5-5 5 5"/>
      </svg>
      <span>Share</span>
    </button>
    {website?<a href={website} target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <ellipse cx="12" cy="12" rx="4.5" ry="10"/>
        <path d="M2 12h20"/>
      </svg>
      <span>Website</span>
    </a>:<span className="qc-profile-action-unavailable" aria-label="Website unavailable">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <ellipse cx="12" cy="12" rx="4.5" ry="10"/>
        <path d="M2 12h20"/>
      </svg>
      <span>Website</span>
    </span>}
    <span className="qc-profile-action-notice" role="status">{notice}</span>
  </div>;
}