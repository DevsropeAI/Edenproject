'use client';

import {useRef,useState} from 'react';
import {mediaUrl} from './showcase-media';
import ui from './showcase.module.css';

function projectItems(data,contractorId,projectIds){
  const groups=projectIds.map(id=>{
    const project=data.projects.find(item=>item.id===id);
    if(!project)return [];
    const media=data.media.filter(item=>item.ownerId===id&&['project_cover','project_image','project_video'].includes(item.ownerType));
    const photos=media.filter(item=>item.mediaType==='image').sort((a,b)=>
      Number(b.ownerType==='project_cover')-Number(a.ownerType==='project_cover')||a.sortOrder-b.sortOrder);
    const cover=photos[0]?mediaUrl(contractorId,photos[0].id)+'&preview=1':'';
    return [
      ...photos.map((item,index)=>({key:id+':media:'+item.id,image:mediaUrl(contractorId,item.id)+'&preview=1',label:item.photoTitle||'Photo '+(index+1)})),
      ...media.filter(item=>item.mediaType==='video').sort((a,b)=>a.sortOrder-b.sortOrder)
        .map((item,index)=>({key:id+':media:'+item.id,image:cover,label:'Video '+(index+1),video:true})),
      ...(project.youtubeIds??[]).map((video,index)=>({key:id+':youtube:'+video,image:'https://i.ytimg.com/vi/'+video+'/hqdefault.jpg',label:'YouTube '+(index+1),video:true})),
      ...(project.driveVideoUrls??[]).map((value,index)=>{
        const url=new URL(value);
        const fileId=url.pathname.split('/')[3];
        const thumbnail=new URL('https://drive.google.com/thumbnail');
        thumbnail.searchParams.set('id',fileId);
        thumbnail.searchParams.set('sz','w400');
        const resourceKey=url.searchParams.get('resourcekey');
        if(resourceKey)thumbnail.searchParams.set('resourcekey',resourceKey);
        return {key:id+':drive:'+fileId,image:thumbnail.href,label:'Google Drive '+(index+1),video:true};
      }),
    ].map(item=>({...item,project:project.name}));
  });
  const result=[];
  for(let i=0;i<Math.max(0,...groups.map(group=>group.length));i++){
    for(const group of groups)if(group[i])result.push(group[i]);
  }
  return result;
}

export default function ListCategories({data,contractorId,request,refresh,run,busy,setMessage}){
  const [draft,setDraft]=useState(null);
  const dragging=useRef(null);
  const categories=data.listCategories??[];
  const items=draft?projectItems(data,contractorId,draft.projectIds):[];
  const byKey=new Map(items.map(item=>[item.key,item]));
  const chosen=(draft?.featuredKeys??[]).filter(key=>byKey.has(key));
  const featured=[...new Set([...chosen,...items.map(item=>item.key)])].slice(0,4);
  function open(category){
    setDraft(category?{...category,projectIds:category.projectIds.filter(id=>data.projects.some(project=>project.id===id))}
      :{id:null,name:'',projectIds:[],featuredKeys:[]});
  }
  function move(key,index){
    const next=featured.filter(value=>value!==key);
    next.splice(index,0,key);
    setDraft({...draft,featuredKeys:next.slice(0,4)});
  }
  async function save(event){
    event.preventDefault();
    await run(async()=>{
      await request('save:list-categories',draft.id,{name:draft.name,projectIds:draft.projectIds,featuredKeys:chosen});
      await refresh();
      setDraft(null);
      setMessage('List category saved.');
    });
  }
  async function setFeatured(category){
    await run(async()=>{
      await request('save:list-categories',category.id,{setFeatured:true});
      await refresh();
      setMessage('Featured profile category updated.');
    });
  }
  async function remove(category){
    if(!window.confirm('Remove this list category? Its projects and media will still be available.'))return;
    await run(async()=>{
      await request('delete:list-categories',category.id);
      await refresh();
      if(draft?.id===category.id)setDraft(null);
      setMessage('List category removed.');
    });
  }
  function thumbnail(item){
    return <>{item.image&&<img key={item.image} src={item.image} alt="" loading="lazy" draggable={false}
      onError={event=>{event.currentTarget.style.visibility='hidden';}}/>}
      <span>{item.video?'▶ ':''}{item.project} · {item.label}</span></>;
  }
  return <section className={ui.panel}>
    <header className={ui.panelHeader}><div><h2>List categories</h2><p>Create multiple categories. Only the featured category appears on the profile. All categories remain available through search.</p></div>
      <button type="button" className="button-primary" disabled={busy||!data.projects.length} onClick={()=>open()}>Create list category</button>
    </header>
    {!data.projects.length&&<p>Add a project before creating a list category.</p>}
    {categories.map(category=><div key={category.id} className={ui.listCategoryRow}>
      <strong>{category.name}{category.isFeatured?' — Featured':''}</strong>
      <button type="button" disabled={busy||category.isFeatured} onClick={()=>setFeatured(category)}>
        {category.isFeatured?'Featured on profile':'Set as Featured'}
      </button>
      <button type="button" disabled={busy} onClick={()=>open(category)}>Edit</button>
      <button type="button" disabled={busy} onClick={()=>remove(category)}>Remove</button>
    </div>)}
    {draft&&<form className={ui.listCategoryForm} onSubmit={save}>
      <label>List name<input value={draft.name} maxLength={120} required placeholder="Summer projects"
        disabled={busy} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <fieldset disabled={busy}><legend>Select projects</legend>
        <div className={ui.listCategoryProjects}>{data.projects.map(project=><label key={project.id}>
          <input type="checkbox" checked={draft.projectIds.includes(project.id)} onChange={event=>setDraft({...draft,
            projectIds:event.target.checked?[...draft.projectIds,project.id]:draft.projectIds.filter(id=>id!==project.id)})}/>
          {project.name}
        </label>)}</div>
      </fieldset>
      {featured.length>0&&<>
        <h3>First on the profile</h3>
        <p>Drag to reorder the first four tiles, or use the arrows. Choose another photo or video to place it first.</p>
        <ol className={ui.listCategoryMedia}>{featured.map((key,index)=><li key={key} draggable={!busy}
          onDragStart={event=>{dragging.current=key;event.dataTransfer.setData('text/plain',key);}}
          onDragEnd={()=>{dragging.current=null;}}
          onDragOver={event=>{if(dragging.current)event.preventDefault();}}
          onDrop={event=>{event.preventDefault();if(!busy&&dragging.current&&dragging.current!==key)move(dragging.current,index);dragging.current=null;}}>
          {thumbnail(byKey.get(key))}
          <div>
            <button type="button" aria-label="Move earlier" disabled={busy||index===0} onClick={()=>move(key,index-1)}>←</button>
            <button type="button" aria-label="Move later" disabled={busy||index===featured.length-1} onClick={()=>move(key,index+1)}>→</button>
          </div>
        </li>)}</ol>
        {chosen.length>0&&<button type="button" disabled={busy} onClick={()=>setDraft({...draft,featuredKeys:[]})}>Use automatic order</button>}
        {items.length>featured.length&&<details><summary>Choose from all project photos and videos</summary>
          <ul className={ui.listCategoryMedia}>{items.filter(item=>!featured.includes(item.key)).map(item=><li key={item.key}>
            {thumbnail(item)}<button type="button" disabled={busy} onClick={()=>move(item.key,0)}>Show first</button>
          </li>)}</ul>
        </details>}
      </>}
      <div className={ui.actions}>
        <button type="submit" className="button-primary" disabled={busy||!draft.projectIds.length}>Save list category</button>
        <button type="button" className="button-secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button>
      </div>
    </form>}
  </section>;
}
