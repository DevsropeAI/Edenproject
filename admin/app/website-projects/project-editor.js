'use client';

import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {websiteProjectsAction} from '../website-projects-actions';
import {encodeImage,grouped,imageUrl} from './shared';
import ui from './projects.module.css';

/** Category <select> with main categories and their subcategories. */
export function CategorySelect({categories,value,onChange,required=true}){
  return <select value={value} onChange={event=>onChange(event.target.value)} required={required}>
    <option value="">Choose a category</option>
    {grouped(categories).map(({main,subs})=><optgroup key={main.id} label={main.name}>
      <option value={main.id}>{main.name} (main category)</option>
      {subs.map(sub=><option key={sub.id} value={sub.id}>{main.name} › {sub.name}</option>)}
    </optgroup>)}
  </select>;
}

function Details({project,categories,siteUrl}){
  const router=useRouter();
  const initial={
    title:project?.title??'',categoryId:project?.categoryId??'',
    description:project?.description??'',published:project?.published??true
  };
  const [form,setForm]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const dirty=JSON.stringify(form)!==JSON.stringify(initial);
  const hasPhotos=(project?.photos.length??0)>0;
  const set=(key,value)=>{setForm({...form,[key]:value});setMessage('');};

  async function save(event){
    event.preventDefault();
    setBusy(true);setError('');setMessage('');
    const result=project
      ?await websiteProjectsAction('POST','/projects/'+project.id,form)
      :await websiteProjectsAction('POST','/projects',form);
    setBusy(false);
    if(!result.ok){setError(result.message);return;}
    if(!project){router.push('/website-projects/'+result.data.id+'?created=1');return;}
    setMessage('Project saved.');
    router.refresh();
  }

  async function remove(){
    if(!confirm('Delete “'+project.title+'” and all of its images? This cannot be undone.'))return;
    setBusy(true);setError('');
    const result=await websiteProjectsAction('DELETE','/projects/'+project.id);
    setBusy(false);
    if(!result.ok){setError(result.message);return;}
    router.push('/website-projects');
    router.refresh();
  }

  return <form className={ui.panel} onSubmit={save}>
    <div className={ui.panelHead}>
      <div>
        <h2>{project?'Project details':'New project'}</h2>
        <p>{project
          ?(!project.published?'Draft — not visible on the website. Tick “Publish on the website” and save to show it.'
            :hasPhotos?'Published — visible on the website.':'Published — it will appear on the website once you add an image.')
          :'Save the details, then add images. The project appears on the website once it has an image.'}</p>
      </div>
      {project?.published&&siteUrl&&<a className={ui.secondary} href={siteUrl+'/projects/'+project.slug} target="_blank" rel="noopener noreferrer">View on website ↗</a>}
    </div>
    <div className={ui.form}>
      <label>Project title
        <input value={form.title} maxLength={160} required onChange={event=>set('title',event.target.value)} placeholder="e.g. Modern Family Home"/>
      </label>
      <label>Category
        <CategorySelect categories={categories} value={form.categoryId} onChange={value=>set('categoryId',value)}/>
        <span className={ui.hint}>Manage the list under the Categories tab.</span>
      </label>
      <label className={ui.full}>Description
        <textarea value={form.description} maxLength={5000} onChange={event=>set('description',event.target.value)} placeholder="What was done, materials, style…"/>
      </label>
      <label className={ui.check+' '+ui.full}>
        <input type="checkbox" checked={form.published} onChange={event=>set('published',event.target.checked)}/>
        Publish on the website
        <span className={ui.hint}>Untick to keep it as a hidden draft.</span>
      </label>
    </div>
    {error&&<p className={ui.error} role="alert">{error}</p>}
    {message&&<p className={ui.message} role="status">{message}</p>}
    <div className={ui.actions}>
      <button className={ui.primary} disabled={busy||(project&&!dirty)}>{busy?'Saving…':project?'Save details':'Create project'}</button>
      {project&&dirty&&<span className={ui.unsaved}>Unsaved changes</span>}
      {project&&<button type="button" className={ui.danger} disabled={busy} onClick={remove} style={{marginLeft:'auto'}}>Delete project</button>}
    </div>
  </form>;
}

function SavedPhoto({projectId,photo,index,count,busy,onMove,onChanged,setBusy}){
  const [form,setForm]=useState({title:photo.title,description:photo.description});
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const dirty=form.title!==photo.title||form.description!==photo.description;

  async function save(){
    setBusy(true);setError('');
    const result=await websiteProjectsAction('POST','/projects/'+projectId+'/photos/'+photo.id,form);
    setBusy(false);
    if(!result.ok){setError(result.message);return;}
    setSaved(true);
    onChanged();
  }
  async function remove(){
    if(!confirm('Delete this image?'))return;
    setBusy(true);setError('');
    const result=await websiteProjectsAction('DELETE','/projects/'+projectId+'/photos/'+photo.id);
    setBusy(false);
    if(!result.ok){setError(result.message);return;}
    onChanged();
  }

  return <article className={ui.photo}>
    <div className={ui.photoMedia}>
      <img src={imageUrl('photo',photo.id)} alt={photo.title||'Project image '+(index+1)} loading="lazy"/>
      <span className={ui.photoTag}>{index===0?'Cover image':'Image '+(index+1)}</span>
    </div>
    <div className={ui.photoBody}>
      <label className={ui.field}>Title
        <input value={form.title} maxLength={160} onChange={event=>{setForm({...form,title:event.target.value});setSaved(false);}} placeholder="e.g. Open-plan kitchen"/>
      </label>
      <label className={ui.field}>Description
        <textarea value={form.description} maxLength={2000} rows={3} onChange={event=>{setForm({...form,description:event.target.value});setSaved(false);}} placeholder="Describe this image"/>
      </label>
      {error&&<p className={ui.error} role="alert">{error}</p>}
      <div className={ui.actions}>
        <span className={ui.actions}>
          <button type="button" className={ui.ghost} aria-label="Move image earlier" disabled={busy||index===0} onClick={()=>onMove(index,-1)}>←</button>
          <button type="button" className={ui.ghost} aria-label="Move image later" disabled={busy||index===count-1} onClick={()=>onMove(index,1)}>→</button>
        </span>
        <span className={ui.actions}>
          {dirty&&<button type="button" className={ui.primary} disabled={busy} onClick={save}>Save</button>}
          {!dirty&&saved&&<span className={ui.hint}>Saved</span>}
          <button type="button" className={ui.danger} disabled={busy} onClick={remove}>Delete</button>
        </span>
      </div>
    </div>
  </article>;
}

function Photos({project}){
  const router=useRouter();
  const input=useRef(null);
  const [photos,setPhotos]=useState(project.photos);
  const [pending,setPending]=useState([]);
  const [busy,setBusy]=useState(false);
  const [drag,setDrag]=useState(false);
  const [error,setError]=useState('');
  const [progress,setProgress]=useState('');

  useEffect(()=>setPhotos(project.photos),[project.photos]);

  function add(files){
    setError('');
    const accepted=[];
    for(const file of files){
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
        setError(file.name+' is not a JPEG, PNG or WebP image.');
        continue;
      }
      accepted.push({
        key:crypto.randomUUID(),file,preview:URL.createObjectURL(file),
        title:file.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ').slice(0,160),description:''
      });
    }
    setPending(current=>[...current,...accepted]);
  }
  const update=(key,field,value)=>setPending(current=>current.map(item=>item.key===key?{...item,[field]:value}:item));
  function discard(key){
    setPending(current=>current.filter(item=>{
      if(item.key===key)URL.revokeObjectURL(item.preview);
      return item.key!==key;
    }));
  }

  async function upload(){
    setBusy(true);setError('');
    let left=[...pending];
    for(const [index,item] of pending.entries()){
      setProgress('Uploading image '+(index+1)+' of '+pending.length+'…');
      try{
        const data=await encodeImage(item.file);
        const result=await websiteProjectsAction('POST','/projects/'+project.id+'/photos',
          {data,title:item.title,description:item.description});
        if(!result.ok)throw Error(item.file.name+': '+result.message);
        URL.revokeObjectURL(item.preview);
        left=left.filter(entry=>entry.key!==item.key);
        setPending(left);
      }catch(problem){
        setError(problem.message);
        break;
      }
    }
    setProgress('');setBusy(false);
    router.refresh();
  }

  async function move(index,delta){
    const next=[...photos];
    [next[index],next[index+delta]]=[next[index+delta],next[index]];
    setPhotos(next);setBusy(true);setError('');
    const result=await websiteProjectsAction('POST','/projects/'+project.id+'/photos/reorder',{ids:next.map(item=>item.id)});
    setBusy(false);
    if(!result.ok){setError(result.message);setPhotos(photos);}
    router.refresh();
  }

  return <section className={ui.panel} aria-labelledby="project-images">
    <div className={ui.panelHead}>
      <div>
        <h2 id="project-images">Images ({photos.length})</h2>
        <p>Each image has its own title and description. The first image is the project’s cover — use the arrows to reorder.</p>
      </div>
    </div>

    <label className={ui.dropzone} data-active={drag}
      onDragOver={event=>{event.preventDefault();setDrag(true);}}
      onDragLeave={()=>setDrag(false)}
      onDrop={event=>{event.preventDefault();setDrag(false);add([...event.dataTransfer.files]);}}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy}
        onChange={event=>{add([...event.target.files]);event.target.value='';}}/>
      <span>＋ Choose images or drop them here</span>
      <span className={ui.hint}>JPEG, PNG or WebP. Large photos are resized to fit 5 MB.</span>
    </label>

    {pending.length>0&&<>
      <h3 style={{margin:0}}>Ready to upload ({pending.length})</h3>
      <div className={ui.photos}>
        {pending.map(item=><article key={item.key} className={ui.photo} data-pending="true">
          <div className={ui.photoMedia}>
            <img src={item.preview} alt=""/>
            <span className={ui.photoTag+' '+ui.new}>New · not uploaded</span>
          </div>
          <div className={ui.photoBody}>
            <label className={ui.field}>Title
              <input value={item.title} maxLength={160} disabled={busy} onChange={event=>update(item.key,'title',event.target.value)}/>
            </label>
            <label className={ui.field}>Description
              <textarea value={item.description} maxLength={2000} rows={3} disabled={busy} onChange={event=>update(item.key,'description',event.target.value)} placeholder="Describe this image"/>
            </label>
            <div className={ui.actions}>
              <span/>
              <button type="button" className={ui.danger} disabled={busy} onClick={()=>discard(item.key)}>Remove</button>
            </div>
          </div>
        </article>)}
      </div>
      <div className={ui.actions}>
        <button type="button" className={ui.primary} disabled={busy} onClick={upload}>
          {busy&&progress?progress:'Upload '+pending.length+' image'+(pending.length===1?'':'s')}
        </button>
        {!busy&&<button type="button" className={ui.secondary} onClick={()=>{pending.forEach(item=>URL.revokeObjectURL(item.preview));setPending([]);}}>Clear</button>}
      </div>
    </>}

    {error&&<p className={ui.error} role="alert">{error}</p>}

    {photos.length
      ?<div className={ui.photos}>
        {photos.map((photo,index)=><SavedPhoto key={photo.id} projectId={project.id} photo={photo}
          index={index} count={photos.length} busy={busy} setBusy={setBusy} onMove={move} onChanged={()=>router.refresh()}/>)}
      </div>
      :pending.length===0&&<p className={ui.empty}>No images yet.</p>}
  </section>;
}

export default function ProjectEditor({project,categories,siteUrl=''}){
  if(!categories.length){
    return <p className={ui.empty}>Add a category first under the Categories tab.</p>;
  }
  return <>
    <Details key={project?JSON.stringify([project.title,project.categoryId,project.description,project.published,project.photos.length]):'new'}
      project={project} categories={categories} siteUrl={siteUrl}/>
    {project&&<Photos project={project}/>}
  </>;
}
