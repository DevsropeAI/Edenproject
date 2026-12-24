'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {uploadHomePhoto} from '../actions';
import {saveResource,deleteResource} from './actions';

const blank=kind=>({
  kind,title:'',category:'',description:'',
  imageUrl:'',linkUrl:'',active:false,sortOrder:0
});

const imagePath=url=>url.replace('/api/service-images/','/service-images/');

export default function ResourceManager({kind,items}){
  const router=useRouter();
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const title=kind==='library'?'Library':'Training';
  const patch=value=>setDraft(current=>({...current,...value}));

  async function upload(file){
    if(!file)return;
    setBusy(true);setMessage('');
    try{
      const form=new FormData();
      form.set('image',file);
      const result=await uploadHomePhoto(form);
      if(result.ok)patch({imageUrl:result.url});
      else setMessage(result.message);
    }catch{
      setMessage('Image upload failed.');
    }finally{setBusy(false);}
  }

  async function save(event){
    event.preventDefault();
    setBusy(true);setMessage('');
    try{
      const result=await saveResource(draft.id??null,draft);
      if(result.ok){
        setDraft(null);
        setMessage('Resource saved.');
        router.refresh();
      }else setMessage(result.message);
    }catch{
      setMessage('Could not save resource.');
    }finally{setBusy(false);}
  }

  async function remove(item){
    if(!window.confirm('Delete '+item.title+'?'))return;
    setBusy(true);setMessage('');
    try{
      const result=await deleteResource(item.id);
      if(result.ok){
        if(draft?.id===item.id)setDraft(null);
        setMessage('Resource deleted.');
        router.refresh();
      }else setMessage(result.message);
    }catch{
      setMessage('Could not delete resource.');
    }finally{setBusy(false);}
  }

  return <section className="resource-panel">
    <header className="resource-heading">
      <div>
        <h1>Contractor {title}</h1>
        <p>{kind==='library'?'Manage visual resource cards.':'Manage training posters.'}</p>
      </div>
      <button disabled={busy} onClick={()=>{setDraft(blank(kind));setMessage('');}}>
        Add {kind==='library'?'resource':'training poster'}
      </button>
    </header>

    <nav className="resource-tabs">
      <a href="/resources?kind=library" aria-current={kind==='library'?'page':undefined}>Library</a>
      <a href="/resources?kind=training" aria-current={kind==='training'?'page':undefined}>Training</a>
    </nav>

    {message&&<p role="status">{message}</p>}

    {draft&&<form className="resource-form" onSubmit={save}>
      <h2>{draft.id?'Edit':'Create'} {title} item</h2>
      <fieldset disabled={busy}>
        <label>Title
          <input required maxLength={180} value={draft.title}
            onChange={e=>patch({title:e.target.value})}/>
        </label>
        <label>Category
          <input maxLength={120} value={draft.category}
            onChange={e=>patch({category:e.target.value})}/>
        </label>
        <label>Description
          <textarea rows={5} maxLength={12000} value={draft.description}
            onChange={e=>patch({description:e.target.value})}/>
        </label>
        <label>{kind==='training'?'Training poster':'Card image'}
          {draft.imageUrl&&<img className="resource-preview" src={imagePath(draft.imageUrl)} alt="Selected resource"/>}
          <input type="file" accept="image/jpeg,image/png,image/webp"
            onChange={e=>upload(e.target.files?.[0])}/>
          <small>JPEG, PNG or WebP, maximum 2 MB.</small>
        </label>
        <label>Optional external link
          <input type="url" maxLength={1000} placeholder="https://"
            value={draft.linkUrl} onChange={e=>patch({linkUrl:e.target.value})}/>
        </label>
        <label>Display order
          <input type="number" min={-100000} max={100000}
            value={draft.sortOrder}
            onChange={e=>patch({sortOrder:Number(e.target.value)})}/>
        </label>
        <label className="resource-checkbox">
          <input type="checkbox" checked={draft.active}
            onChange={e=>patch({active:e.target.checked})}/>
          Publish in contractor app
        </label>
      </fieldset>
      <div className="resource-buttons">
        <button type="submit" disabled={busy||!draft.imageUrl}>{busy?'Working…':'Save resource'}</button>
        <button type="button" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button>
      </div>
    </form>}

    {!items.length&&<p>No {title.toLowerCase()} items yet.</p>}

    <div className="resource-grid">
      {items.map(item=><article key={item.id}>
        <img src={imagePath(item.imageUrl)} alt={item.title}/>
        <div className="resource-card-body">
          <small>{item.category}</small>
          <h3>{item.title}</h3>
          <p>{item.active?'Published':'Draft'} · Order {item.sortOrder}</p>
          <div className="resource-buttons">
            <button disabled={busy} onClick={()=>{setDraft({...item});setMessage('');}}>Edit</button>
            <button disabled={busy} onClick={()=>remove(item)}>Delete</button>
          </div>
        </div>
      </article>)}
    </div>
  </section>;
}