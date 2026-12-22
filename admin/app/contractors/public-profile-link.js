'use client';
import {useState} from 'react';
import {showcaseAction} from '../showcase-actions';
import ui from './public-profile-link.module.css';
export default function PublicProfileLink({slug,published,baseUrl,contractorId}){
  const [message,setMessage]=useState('');
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  if(!slug)return null;
  const base=baseUrl?.replace(/\/+$/,'')??'';
  const url=base?base+'/'+encodeURIComponent(slug):'';
  async function copy(){
    try{
      if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);setMessage('Link copied.');
    }catch{setMessage('Select the URL above and copy it manually.');}
  }
  async function save(event){
    event.preventDefault();
    if(busy||!contractorId)return;
    setBusy(true);setError('');
    try{
      const result=await showcaseAction(contractorId,'slug',null,{slug:draft});
      if(!result.ok)throw Error(result.message);
      setDraft(null);
      setMessage('Public URL saved.');
    }catch(failure){setError(failure.message||'Could not save the public URL.');}
    finally{setBusy(false);}
  }
  return <div className={ui.card}>
    <div className={ui.heading}><strong>Public profile link</strong><span className={ui.status} data-published={Boolean(published)}>{published?'Published':'Draft'}</span></div>
    <p className={ui.slug}>Slug: <code>{slug}</code> · Use hyphens exactly as shown.</p>
    {url?<>
      <input className={ui.url} aria-label="Public profile URL" readOnly value={url} onFocus={e=>e.target.select()}/>
      <div className={ui.actions}>{published&&<a href={url} target="_blank" rel="noopener noreferrer">Open public profile ↗</a>}<button type="button" onClick={copy}>Copy link</button>
        {contractorId&&draft===null&&<button type="button" onClick={()=>{setDraft(slug);setMessage('');}}>Edit public URL</button>}
      </div>
      {draft!==null&&<form onSubmit={save}>
        <label>URL slug<input className={ui.url} value={draft} maxLength={160} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          onChange={event=>setDraft(event.target.value.toLowerCase())} disabled={busy}/></label>
        <p className={ui.note}>New link <code>{base}/{draft}</code>. Previous links redirect to the new URL.</p>
        {error&&<p role="alert">{error}</p>}
        <div className={ui.actions}>
          <button type="submit" disabled={busy||draft===slug}>{busy?'Saving…':'Save public URL'}</button>
          <button type="button" disabled={busy} onClick={()=>{setDraft(null);setError('');}}>Cancel</button>
        </div>
      </form>}
      {!published&&<p className={ui.note}>Publish the profile before this link becomes available to visitors.</p>}
      {message&&<p className={ui.note} role="status">{message}</p>}
    </>:<p className={ui.note}>Check the admin’s public website URL setting to enable the full link.</p>}
  </div>;
}
