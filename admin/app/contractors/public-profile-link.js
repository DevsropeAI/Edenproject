'use client';
import {useState} from 'react';
import ui from './public-profile-link.module.css';
export default function PublicProfileLink({slug,published,baseUrl}){
  const [message,setMessage]=useState('');
  if(!slug)return null;
  const url=baseUrl?baseUrl.replace(/\/+$/,'')+'/'+encodeURIComponent(slug):'';
  async function copy(){
    try{
      if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);setMessage('Link copied.');
    }catch{setMessage('Select the URL above and copy it manually.');}
  }
  return <div className={ui.card}>
    <div className={ui.heading}><strong>Public profile link</strong><span className={ui.status} data-published={Boolean(published)}>{published?'Published':'Draft'}</span></div>
    <p className={ui.slug}>Slug: <code>{slug}</code> · Use hyphens exactly as shown.</p>
    {url?<>
      <input className={ui.url} aria-label="Public profile URL" readOnly value={url} onFocus={e=>e.target.select()}/>
      <div className={ui.actions}>{published&&<a href={url} target="_blank" rel="noopener noreferrer">Open public profile ↗</a>}<button type="button" onClick={copy}>Copy link</button></div>
      {!published&&<p className={ui.note}>Publish the profile before this link becomes available to visitors.</p>}
      {message&&<p className={ui.note} role="status">{message}</p>}
    </>:<p className={ui.note}>Check the admin’s public website URL setting to enable the full link.</p>}
  </div>;
}
