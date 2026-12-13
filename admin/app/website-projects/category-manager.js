'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {websiteProjectsAction} from '../website-projects-actions';
import {encodeImage,grouped,imageUrl} from './shared';
import ui from './projects.module.css';

const iconLabels={grid:'Grid',house:'House',kitchen:'Kitchen',bath:'Bath',sofa:'Sofa',bed:'Bed',plant:'Plant',tools:'Tools',door:'Door',brief:'Briefcase'};

/** Add / edit form for one category. `category` is null when adding. */
function CategoryForm({category,parentId,mains,icons,onDone,onCancel}){
  const [form,setForm]=useState({
    name:category?.name??'',icon:category?.icon??(parentId?'grid':'grid'),
    parentId:category?category.parentId??'':parentId??''
  });
  const [image,setImage]=useState(null);// {file,preview} | 'remove' | null
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const hasChildren=category&&!category.parentId&&mains.childCount(category.id)>0;

  async function submit(event){
    event.preventDefault();
    setBusy(true);setError('');
    try{
      const body={name:form.name,icon:form.icon,parentId:form.parentId||null};
      if(image==='remove')body.image=null;
      else if(image)body.image=await encodeImage(image.file);
      const result=category
        ?await websiteProjectsAction('POST','/categories/'+category.id,body)
        :await websiteProjectsAction('POST','/categories',body);
      if(!result.ok)throw Error(result.message);
      onDone();
    }catch(problem){
      setError(problem.message);
      setBusy(false);
    }
  }

  const preview=image&&image!=='remove'?image.preview:image!=='remove'&&category?.hasImage?imageUrl('category',category.id):null;

  return <form className={ui.catForm} onSubmit={submit}>
    <div className={ui.form}>
      <label>Name
        <input value={form.name} maxLength={80} required autoFocus onChange={event=>setForm({...form,name:event.target.value})} placeholder={form.parentId?'e.g. Kitchens':'e.g. Interior'}/>
      </label>
      <label>Level
        <select value={form.parentId} disabled={hasChildren} onChange={event=>setForm({...form,parentId:event.target.value})}>
          <option value="">Main category</option>
          {mains.list.filter(main=>main.id!==category?.id).map(main=><option key={main.id} value={main.id}>Subcategory of {main.name}</option>)}
        </select>
        {hasChildren&&<span className={ui.hint}>Has subcategories, so it stays a main category.</span>}
      </label>
      <label>Icon
        <select value={form.icon} onChange={event=>setForm({...form,icon:event.target.value})}>
          {icons.map(icon=><option key={icon} value={icon}>{iconLabels[icon]??icon}</option>)}
        </select>
        <span className={ui.hint}>Shown in the website’s quick category bar.</span>
      </label>
      <div className={ui.field}>Image
        <div className={ui.imagePick}>
          {preview&&<img src={preview} alt=""/>}
          <label className={ui.secondary}>
            {preview?'Replace image':'Choose image'}
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{
              const file=event.target.files[0];
              if(file)setImage({file,preview:URL.createObjectURL(file)});
              event.target.value='';
            }}/>
          </label>
          {preview&&<button type="button" className={ui.ghost} onClick={()=>setImage(category?.hasImage?'remove':null)}>Remove image</button>}
        </div>
        <span className={ui.hint}>Used on the website’s category cards. Optional.</span>
      </div>
    </div>
    {error&&<p className={ui.error} role="alert" style={{marginTop:12}}>{error}</p>}
    <div className={ui.actions} style={{marginTop:12}}>
      <button className={ui.primary} disabled={busy}>{busy?'Saving…':category?'Save category':'Add category'}</button>
      <button type="button" className={ui.secondary} disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

export default function CategoryManager({categories,icons}){
  const router=useRouter();
  const [editing,setEditing]=useState(null);// category id | 'new-main' | 'new-sub:<mainId>'
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const groups=grouped(categories);
  const mains={list:groups.map(group=>group.main),childCount:id=>categories.filter(item=>item.parentId===id).length};
  const done=()=>{setEditing(null);router.refresh();};

  async function remove(category){
    if(!confirm('Delete the category “'+category.name+'”?'))return;
    setBusy(true);setError('');
    const result=await websiteProjectsAction('DELETE','/categories/'+category.id);
    setBusy(false);
    if(!result.ok)setError(result.message);
    else router.refresh();
  }

  async function move(list,index,delta){
    const next=[...list];
    [next[index],next[index+delta]]=[next[index+delta],next[index]];
    setBusy(true);setError('');
    const result=await websiteProjectsAction('POST','/categories/reorder',{ids:next.map(item=>item.id)});
    setBusy(false);
    if(!result.ok)setError(result.message);
    else router.refresh();
  }

  // Called as a function (not <Row/>) so open forms keep their state across re-renders.
  function row(category,list,index){
    const count=category.projectCount;
    const childCount=categories.filter(item=>item.parentId===category.id).length;
    const deleteReason=count>0?'Move or delete the projects in this category before deleting it.':childCount>0?'Move or delete its subcategories before deleting this category.':'';
    return <div key={category.id}>
      <div className={ui.cat}>
        {category.hasImage
          ?<img className={ui.catImg} src={imageUrl('category',category.id)} alt=""/>
          :<div className={ui.catImg}>No image</div>}
        <div>
          <h3>{category.name}</h3>
          <p>{category.parentId?'Subcategory':'Main category'} · /categories/{category.slug} · {count} project{count===1?'':'s'}</p>
          {deleteReason&&<p className={ui.hint}>{deleteReason}</p>}
        </div>
        <div className={ui.rowActions}>
          <button type="button" className={ui.ghost} aria-label={'Move '+category.name+' up'} disabled={busy||index===0} onClick={()=>move(list,index,-1)}>↑</button>
          <button type="button" className={ui.ghost} aria-label={'Move '+category.name+' down'} disabled={busy||index===list.length-1} onClick={()=>move(list,index,1)}>↓</button>
          <button type="button" className={ui.secondary} disabled={busy} onClick={()=>setEditing(editing===category.id?null:category.id)}>Edit</button>
          <button type="button" className={ui.danger} disabled={busy||Boolean(deleteReason)} title={deleteReason||'Delete empty category'} aria-label={'Delete '+category.name} onClick={()=>remove(category)}>Delete</button>
        </div>
      </div>
      {editing===category.id&&<CategoryForm category={category} mains={mains} icons={icons} onDone={done} onCancel={()=>setEditing(null)}/>}
    </div>;
  }

  return <div className={ui.page}>
    <div className={ui.panelHead}>
      <p style={{margin:0}}>Main categories (like Interior or Landscape) group subcategories (like Kitchens or Bathrooms). A project can belong to either.</p>
      <button type="button" className={ui.primary} onClick={()=>setEditing('new-main')}>+ Add main category</button>
    </div>
    {error&&<p className={ui.error} role="alert">{error}</p>}
    {editing==='new-main'&&<div className={ui.group}><CategoryForm category={null} parentId={null} mains={mains} icons={icons} onDone={done} onCancel={()=>setEditing(null)}/></div>}
    {!groups.length&&<p className={ui.empty}>No categories yet.</p>}
    <div className={ui.groups}>
      {groups.map(({main,subs},index)=><section key={main.id} className={ui.group} aria-label={main.name}>
        {row(main,mains.list,index)}
        <div className={ui.subs}>
          {subs.map((sub,subIndex)=>row(sub,subs,subIndex))}
          {editing==='new-sub:'+main.id
            ?<CategoryForm category={null} parentId={main.id} mains={mains} icons={icons} onDone={done} onCancel={()=>setEditing(null)}/>
            :<div className={ui.cat} style={{gridTemplateColumns:'1fr'}}>
              <button type="button" className={ui.ghost} style={{justifySelf:'start'}} onClick={()=>setEditing('new-sub:'+main.id)}>+ Add subcategory to {main.name}</button>
            </div>}
        </div>
      </section>)}
    </div>
  </div>;
}
