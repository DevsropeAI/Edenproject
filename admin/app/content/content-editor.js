'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveHomeContent,uploadHomePhoto} from '../actions';
function Photo({url,onChange,onBusy}){
  const [message,setMessage]=useState('');const [uploading,setUploading]=useState(false);
  async function choose(file){
    if(!file)return;
    if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){setMessage('Choose a JPEG, PNG or WebP under 2 MB.');return;}
    setUploading(true);onBusy(1);setMessage('');
    try{const form=new FormData();form.set('image',file);const result=await uploadHomePhoto(form);if(result.ok)onChange(result.url);else setMessage(result.message);}
    catch{setMessage('Upload failed. Please retry.');}finally{setUploading(false);onBusy(-1);}
  }
  return <div className="content-photo-control">{url?<img src={url.replace('/api/service-images/','/service-images/')} alt="Selected picture"/>:<div className="content-photo-placeholder">Picture placeholder</div>}
    <input aria-label="Upload picture" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e=>choose(e.target.files?.[0])}/>
    {url&&<button type="button" className="content-secondary" disabled={uploading} onClick={()=>onChange('')}>Remove picture</button>}
    <small>{uploading?'Uploading…':'JPEG, PNG or WebP · up to 2 MB'}</small>{message&&<p role="alert">{message}</p>}
  </div>;
}
export default function ContentEditor({initial}){
  const router=useRouter();const [draft,setDraft]=useState(initial);const [busy,setBusy]=useState(false);const [uploads,setUploads]=useState(0);const [message,setMessage]=useState('');
  const patch=value=>setDraft(current=>({...current,...value}));
  const photo=(key,index,value)=>setDraft(current=>({...current,[key]:current[key].map((item,i)=>i===index?{...item,...value}:item)}));
  const uploadBusy=delta=>setUploads(n=>n+delta);
  function move(key,index,offset){const next=[...draft[key]];[next[index],next[index+offset]]=[next[index+offset],next[index]];patch({[key]:next});}
  async function save(e){e.preventDefault();setBusy(true);setMessage('');try{
    const result=await saveHomeContent(draft.id??null,draft);
    if(result.ok){patch({id:result.id});setMessage('Saved. '+(draft.active?'Published on customer home.':'Kept as a draft.'));router.refresh();}else setMessage(result.message);
  }catch{setMessage('Could not save. Check your connection and try again.');}finally{setBusy(false);}}
  return <form className="content-editor" onSubmit={save}>
    <fieldset disabled={busy||uploads>0}><label>Heading<input required maxLength={180} value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
      <label>Caption / introduction<textarea maxLength={500} rows={3} value={draft.caption} onChange={e=>patch({caption:e.target.value})}/></label>
      <div className="content-controls"><label>Publication<select value={draft.active?'published':'draft'} onChange={e=>patch({active:e.target.value==='published'})}><option value="draft">Draft — hidden</option><option value="published">Published</option></select></label><label>Display order<input type="number" min={-100000} max={100000} value={draft.sortOrder} onChange={e=>patch({sortOrder:Number(e.target.value)})}/></label></div>
      {draft.kind==='blog'&&<section><h2>Cover picture</h2><Photo url={draft.coverUrl} onChange={url=>patch({coverUrl:url})} onBusy={uploadBusy}/></section>}
      {draft.kind==='idea'?<section><div className="content-list-heading"><h2>Photos</h2><button type="button" className="content-secondary" disabled={draft.media.length>=20} onClick={()=>patch({media:[...draft.media,{id:crypto.randomUUID().replaceAll('-',''),url:'',caption:''}]})}>Add picture</button></div><p>Add photographs in the order customers should swipe through them. Blank slots show a placeholder until you upload.</p>
        {draft.media.map((item,index)=><article className="content-block" key={item.id}><h3>Picture {index+1}</h3><Photo url={item.url} onChange={url=>photo('media',index,{url})} onBusy={uploadBusy}/><label>Photo caption<input maxLength={300} value={item.caption} onChange={e=>photo('media',index,{caption:e.target.value})}/></label><div className="content-controls"><button type="button" disabled={!index} onClick={()=>move('media',index,-1)}>Move up</button><button type="button" disabled={index===draft.media.length-1} onClick={()=>move('media',index,1)}>Move down</button><button type="button" onClick={()=>patch({media:draft.media.filter((_,i)=>i!==index)})}>Remove slot</button></div></article>)}
      </section>:<section><h2>Article content</h2><p>Add paragraphs and insert pictures between them. Use Move up / Move down to arrange your article.</p>
        {draft.body.map((block,index)=><article className="content-block" key={index}><h3>{block.type==='paragraph'?'Paragraph':'Picture'} {index+1}</h3>{block.type==='paragraph'?<textarea aria-label={'Paragraph '+(index+1)} required maxLength={12000} rows={7} value={block.text} onChange={e=>photo('body',index,{text:e.target.value})}/>:<><Photo url={block.url} onChange={url=>photo('body',index,{url})} onBusy={uploadBusy}/><label>Caption<input maxLength={300} value={block.caption} onChange={e=>photo('body',index,{caption:e.target.value})}/></label></>}
          <div className="content-controls"><button type="button" disabled={!index} onClick={()=>move('body',index,-1)}>Move up</button><button type="button" disabled={index===draft.body.length-1} onClick={()=>move('body',index,1)}>Move down</button><button type="button" onClick={()=>patch({body:draft.body.filter((_,i)=>i!==index)})}>Remove block</button></div></article>)}
        <div className="content-controls"><button type="button" className="content-secondary" disabled={draft.body.length>=60} onClick={()=>patch({body:[...draft.body,{type:'paragraph',text:''}]})}>Add paragraph</button><button type="button" className="content-secondary" disabled={draft.body.length>=60} onClick={()=>patch({body:[...draft.body,{type:'image',url:'',caption:''}]})}>Insert picture</button></div>
      </section>}
    </fieldset>
    <div className="content-save"><span role="status">{message}</span><button className="content-primary" disabled={busy||uploads>0} type="submit">{uploads?'Uploading…':busy?'Saving…':'Save '+(draft.kind==='idea'?'post':'blog')}</button></div>
  </form>;
}
