'use client';

import {useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {websiteProjectsAction} from '../website-projects-actions';
import {categoryLabel,grouped,imageUrl} from './shared';
import ui from './projects.module.css';

export default function ProjectList({projects,categories,siteUrl}){
  const router=useRouter();
  const [order,setOrder]=useState(projects);
  const [filter,setFilter]=useState('');
  const [search,setSearch]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  const visible=useMemo(()=>order.filter(project=>{
    const category=categories.find(item=>item.id===project.categoryId);
    const inFilter=!filter||project.categoryId===filter||category?.parentId===filter;
    return inFilter&&(!search||project.title.toLowerCase().includes(search.toLowerCase()));
  }),[order,filter,search,categories]);

  async function move(index,delta){
    const next=[...order];
    const target=index+delta;
    if(target<0||target>=next.length)return;
    [next[index],next[target]]=[next[target],next[index]];
    setOrder(next);setBusy(true);setError('');
    const result=await websiteProjectsAction('POST','/projects/reorder',{ids:next.map(item=>item.id)});
    setBusy(false);
    if(!result.ok){setError(result.message);setOrder(order);}
    else router.refresh();
  }

  async function remove(project){
    if(!confirm('Delete “'+project.title+'” and all of its images? This cannot be undone.'))return;
    setBusy(true);setError('');
    const result=await websiteProjectsAction('DELETE','/projects/'+project.id);
    setBusy(false);
    if(!result.ok){setError(result.message);return;}
    setOrder(current=>current.filter(item=>item.id!==project.id));
    router.refresh();
  }

  if(!projects.length){
    return <p className={ui.empty}>No projects yet. Click “Add project” to create the first one.</p>;
  }
  const filtering=Boolean(filter||search);

  return <div className={ui.page}>
    <div className={ui.filters}>
      <select value={filter} onChange={event=>setFilter(event.target.value)} aria-label="Filter by category">
        <option value="">All categories</option>
        {grouped(categories).map(({main,subs})=><optgroup key={main.id} label={main.name}>
          <option value={main.id}>All {main.name}</option>
          {subs.map(sub=><option key={sub.id} value={sub.id}>{sub.name}</option>)}
        </optgroup>)}
      </select>
      <input type="search" placeholder="Search projects" value={search} onChange={event=>setSearch(event.target.value)} aria-label="Search projects"/>
    </div>
    {error&&<p className={ui.error} role="alert">{error}</p>}
    {filtering&&<p className={ui.hint}>Clear the filter to change the display order.</p>}
    <div className={ui.list}>
      {visible.map(project=>{
        const index=order.indexOf(project);
        return <article key={project.id} className={ui.row}>
          {project.coverId
            ?<img className={ui.thumb} src={imageUrl('photo',project.coverId)} alt=""/>
            :<div className={ui.thumb}>No image</div>}
          <div>
            <h3>{project.title}</h3>
            <p>
              <span className={ui.badge+' '+(project.published?ui.live:ui.draft)}>{project.published?'Published':'Draft'}</span>
              {categoryLabel(categories,project.categoryId)} · {project.photoCount} image{project.photoCount===1?'':'s'}
              {project.published&&!project.photoCount&&' · add an image to show it on the website'}
            </p>
            {project.published&&siteUrl&&<p><a href={siteUrl+'/projects/'+project.slug} target="_blank" rel="noopener noreferrer">{siteUrl}/projects/{project.slug} ↗</a></p>}
          </div>
          <div className={ui.rowActions}>
            <button type="button" className={ui.ghost} aria-label={'Move '+project.title+' up'} disabled={busy||filtering||index===0} onClick={()=>move(index,-1)}>↑</button>
            <button type="button" className={ui.ghost} aria-label={'Move '+project.title+' down'} disabled={busy||filtering||index===order.length-1} onClick={()=>move(index,1)}>↓</button>
            <a className={ui.secondary} href={'/website-projects/'+project.id}>Edit</a>
            <button type="button" className={ui.danger} disabled={busy} onClick={()=>remove(project)} aria-label={'Delete '+project.title}>Delete</button>
          </div>
        </article>;
      })}
      {!visible.length&&<p className={ui.empty}>No projects match.</p>}
    </div>
  </div>;
}
