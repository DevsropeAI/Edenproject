'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {searchHomeProjects,saveHomeProjectPosts} from '../actions';
import ui from './project-feed-editor.module.css';

export default function ProjectFeedEditor({initial}){
  const router=useRouter();
  const [query,setQuery]=useState(''),[page,setPage]=useState(0),[results,setResults]=useState([]),[hasMore,setHasMore]=useState(false);
  const [selected,setSelected]=useState([]),[loading,setLoading]=useState(true),[initializing,setInitializing]=useState(Boolean(initial.id));
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const [active,setActive]=useState(initial.id?initial.active:true),[order,setOrder]=useState(initial.sortOrder||0);
  const dragging=useRef(null);
  useEffect(()=>{
    if(!initial.id)return;
    let alive=true;
    const projectId=initial.media?.[0]?.source==='contractor-project'?initial.media[0].projectId:null;
    if(!projectId){setInitializing(false);return;}
    searchHomeProjects('',0,[projectId]).then(result=>{
      if(!alive)return;
      if(!result.ok)setError(result.message);
      else if(!result.projects.length)setError('The source project is no longer available. Choose another project to replace this post.');
      else setSelected([{...result.projects[0],postId:initial.id,title:initial.title,caption:initial.caption,
        photoIds:initial.media.map(photo=>photo.id).filter(id=>result.projects[0].photos.some(photo=>photo.id===id))}]);
    }).catch(()=>{if(alive)setError('Could not load the selected project.');}).finally(()=>{if(alive)setInitializing(false);});
    return ()=>{alive=false;};
  },[initial]);
  useEffect(()=>{
    let alive=true;
    setLoading(true);
    const timer=setTimeout(()=>searchHomeProjects(query,page).then(result=>{
      if(!alive)return;
      if(!result.ok)setError(result.message);
      else{setResults(result.projects);setHasMore(result.hasMore);setError('');}
    }).catch(()=>{if(alive)setError('Could not search projects. Please retry.');}).finally(()=>{if(alive)setLoading(false);}),250);
    return ()=>{alive=false;clearTimeout(timer);};
  },[query,page,retry]);
  function toggle(project){
    if(selected.some(item=>item.id===project.id))setSelected(selected.filter(item=>item.id!==project.id));
    else setSelected([...selected,{...project,postId:initial.id&&selected.length===0?initial.id:undefined,
      title:project.name,caption:'',photoIds:project.photos.slice(0,4).map(photo=>photo.id)}]);
  }
  function patch(id,changes){setSelected(items=>items.map(item=>item.id===id?{...item,...changes}:item));}
  function movePhoto(project,id,position){
    const ids=project.photoIds.filter(value=>value!==id);ids.splice(position,0,id);patch(project.id,{photoIds:ids});
  }
  async function save(event){
    event.preventDefault();setBusy(true);setError('');
    try{
      const result=await saveHomeProjectPosts(selected.map((project,index)=>({id:project.postId??(initial.id&&index===0&&!selected.some(item=>item.postId)?initial.id:undefined),projectId:project.id,title:project.title,
        caption:project.caption,photoIds:project.photoIds,active,sortOrder:Number(order)+index})));
      if(!result.ok){setError(result.message);return;}
      router.push('/content/ideas');router.refresh();
    }catch{setError('Could not save the selected projects. Please retry.');}
    finally{setBusy(false);}
  }
  return <form onSubmit={save} className={ui.editor}>
    <p>Choose existing subcontractor projects. Each selected project creates a home feed post with up to four preview photos and a link to its professional.</p>
    {initial.id&&initial.media?.[0]?.source!=='contractor-project'&&<p>This older post uses separate uploads. Select a project to replace its photos.</p>}
    {error&&<p role="alert">{error} <button type="button" onClick={()=>setRetry(value=>value+1)}>Retry search</button></p>}
    <fieldset disabled={busy||initializing}>
      <label>Search projects<input type="search" value={query} placeholder="Kitchen, bathroom, contractor name…" onChange={event=>{setQuery(event.target.value);setPage(0);}}/></label>
      {loading?<p role="status">Searching projects…</p>:<div className={ui.results}>
        {results.map(project=><label key={project.id} className={ui.result}>
          <input type="checkbox" checked={selected.some(item=>item.id===project.id)} disabled={!selected.some(item=>item.id===project.id)&&(selected.length>=25||!project.photos.length)} onChange={()=>toggle(project)}/>
          {project.photos[0]&&<img src={`/contractors/${project.contractorId}/media?id=${project.photos[0].id}&preview=1`} alt="" loading="lazy"/>}
          <span><strong>{project.name}</strong><small>{project.contractorName} · {project.photos.length} photos{!project.published?' · Contractor profile is draft':''}</small></span>
        </label>)}
        {!results.length&&<p>No matching projects.</p>}
      </div>}
      <div className={ui.actions}>
        <button type="button" disabled={loading||page===0} onClick={()=>setPage(value=>value-1)}>Previous</button>
        <span>Page {page+1}</span>
        <button type="button" disabled={loading||!hasMore} onClick={()=>setPage(value=>value+1)}>Next</button>
      </div>
      <div className={ui.actions}>
        <label>Publication<select value={active?'published':'draft'} onChange={event=>setActive(event.target.value==='published')}><option value="published">Published</option><option value="draft">Draft</option></select></label>
        <label>Starting display order<input type="number" min="-100000" max="99975" value={order} onChange={event=>setOrder(event.target.value)} required/></label>
      </div>
      <h2>Selected projects ({selected.length})</h2>
      {selected.map(project=><section key={project.id} className={ui.selection}>
        <div className={ui.actions}><h3>{project.name} · {project.contractorName}</h3><button type="button" onClick={()=>toggle(project)}>Remove project</button></div>
        <label>Home feed heading<input required maxLength={180} value={project.title} onChange={event=>patch(project.id,{title:event.target.value})}/></label>
        <label>Introduction<textarea maxLength={500} value={project.caption} onChange={event=>patch(project.id,{caption:event.target.value})}/></label>
        <p>Select one to four preview photos. Drag the chosen previews or use the arrows to arrange them.</p>
        <ol className={ui.photos}>{project.photoIds.map((id,index)=><li key={id} draggable={!busy}
          onDragStart={event=>{dragging.current={projectId:project.id,id};event.dataTransfer.setData('text/plain',id);}} onDragEnd={()=>{dragging.current=null;}}
          onDragOver={event=>{if(dragging.current?.projectId===project.id)event.preventDefault();}}
          onDrop={event=>{event.preventDefault();if(dragging.current?.projectId===project.id)movePhoto(project,dragging.current.id,index);dragging.current=null;}}>
          <img src={`/contractors/${project.contractorId}/media?id=${id}&preview=1`} alt={`Preview ${index+1}`} draggable={false} loading="lazy"/>
          <div className={ui.actions}><button type="button" aria-label="Move photo earlier" disabled={!index} onClick={()=>movePhoto(project,id,index-1)}>←</button><button type="button" aria-label="Move photo later" disabled={index===project.photoIds.length-1} onClick={()=>movePhoto(project,id,index+1)}>→</button></div>
        </li>)}</ol>
        <div className={ui.photos}>{project.photos.map(photo=><label key={photo.id}>
          <img src={`/contractors/${project.contractorId}/media?id=${photo.id}&preview=1`} alt={photo.caption||'Project photo'} loading="lazy"/>
          <input type="checkbox" checked={project.photoIds.includes(photo.id)} disabled={!project.photoIds.includes(photo.id)&&project.photoIds.length>=4}
            onChange={event=>patch(project.id,{photoIds:event.target.checked?[...project.photoIds,photo.id]:project.photoIds.filter(id=>id!==photo.id)})}/>
          {photo.caption||'Use in preview'}
        </label>)}</div>
      </section>)}
      <button type="submit" className="content-primary" disabled={busy||initializing||!selected.length||selected.some(project=>!project.photoIds.length)}>{busy?'Saving…':'Save project posts'}</button>
    </fieldset>
  </form>;
}
