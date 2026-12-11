'use client';

import {useEffect,useState} from 'react';
import {portfolioAction} from '../../portfolio-actions';
import styles from './portfolio-editor.module.css';

export default function ProfilePublication({
  contractorId,projects,identity,onChanged,onBusyChange
}){
  const [media,setMedia]=useState([]);
  const [gallery,setGallery]=useState('');
  const [published,setPublished]=useState(identity?.published??false);
  const [phone,setPhone]=useState(identity?.showPhone??false);
  const [address,setAddress]=useState(identity?.showAddress??false);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    onBusyChange?.(busy);
    return ()=>onBusyChange?.(false);
  },[busy,onBusyChange]);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [previews,setPreviews]=useState({});

  async function request(action,id=null,body={}){
    const response=await portfolioAction(
      contractorId,action,id,body
    );

    if(!response.ok)throw Error(response.message);

    return response.data;
  }

  async function refresh(){
    const result=await request('listMedia');
    setMedia(result.media);
  }

  useEffect(()=>{
    let alive=true;

    portfolioAction(contractorId,'listMedia').then(result=>{
      if(!alive)return;

      if(result.ok)setMedia(result.data.media);
      else setError(result.message);
    }).catch(()=>{
      if(alive)setError('Unable to load images.');
    });

    return ()=>{alive=false;};
  },[contractorId]);

  const activeGallery=projects.some(p=>p.id===gallery)
    ?gallery:'';

  async function upload(event){
    const files=Array.from(event.target.files??[]);
    event.target.value='';

    if(!files.length)return;

    setBusy(true);
    setError('');
    setMessage('');

    let completed=0;

    try{
      for(const file of files){
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||
           !file.size||file.size>2097152){
          throw Error('Choose JPEG, PNG or WebP up to 2 MB each.');
        }
      }

      for(const file of files){
        setMessage(
          'Uploading '+(completed+1)+' / '+files.length
        );

        const value=await new Promise((resolve,reject)=>{
          const reader=new FileReader();

          reader.onload=()=>resolve(
            String(reader.result).split(',')[1]
          );

          reader.onerror=reject;
          reader.readAsDataURL(file);
        });

        await request('uploadImage',null,{
          projectId:activeGallery||null,
          image:value
        });

        completed++;
      }

      setMessage(completed+' images uploaded.');

    }catch(error){
      setError(error.message);
      setMessage(completed+' images uploaded before stopping.');
    }finally{
      try{await refresh();}
      catch(error){setError(error.message);}

      setBusy(false);
    }
  }

  async function preview(item){
    try{
      const result=await request('readMedia',item.id);

      setPreviews(previous=>({
        ...previous,
        [item.id]:
          'data:'+result.mimeType+';base64,'+result.image
      }));
    }catch(error){
      setError(error.message);
    }
  }

  async function remove(item){
    if(!window.confirm('Remove this portfolio image?'))return;

    setBusy(true);

    try{
      await request('deleteMedia',item.id);

      setPreviews(previous=>{
        const copy={...previous};
        delete copy[item.id];
        return copy;
      });

      await refresh();
      setMessage('Image removed.');
    }catch(error){
      setError(error.message);
    }finally{
      setBusy(false);
    }
  }

  async function save(){
    setBusy(true);
    setError('');
    setMessage('');

    try{
      await request('saveVisibility',null,{
        published,
        showPhone:phone,
        showAddress:address,
        confirmPublication:confirmed
      });

      await onChanged();

      setMessage(
        published?'Public profile published.':'Profile is private.'
      );
    }catch(error){
      setError(error.message);
    }finally{
      setBusy(false);
    }
  }

  return (
    <div className={styles.section}>
      <h3>Profile cover photographs</h3>

      <div className={styles.fields}>
        <label>
          Gallery
          <select value={activeGallery}
            disabled={busy}
            onChange={e=>setGallery(e.target.value)}>
            <option value="">Profile cover images</option>
            {projects.map(project=>(
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Upload photographs
          <input type="file" multiple disabled={busy}
            accept="image/jpeg,image/png,image/webp"
            onChange={upload}/>
        </label>
      </div>

      <small>JPEG, PNG or WebP · 2 MB per image.</small>

      <div className={styles.projects}>
        {media.filter(item=>
          (item.projectId??'')===activeGallery
        ).map(item=>(
          <article key={item.id} className={styles.project}>
            <div className={styles.projectImage}>
              {previews[item.id]?(
                <img src={previews[item.id]} alt="Portfolio image"
                  style={{
                    width:'100%',height:'100%',objectFit:'cover'
                  }}/>
              ):(
                <button type="button" onClick={()=>preview(item)}>
                  Preview photograph
                </button>
              )}
            </div>

            <div className={styles.projectBody}>
              <button type="button" disabled={busy}
                onClick={()=>remove(item)}>
                Remove photograph
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className={styles.section}>
        <h3>Public profile visibility</h3>

        <p>
          Profile URL slug: <strong>/{identity?.slug??'Not created yet'}</strong>
        </p>

        <p>Current status: {identity?.published?'Published':'Private'}</p>

        {[
          ['Publish business profile',published,setPublished],
          ['Display business phone',phone,setPhone],
          ['Display business address',address,setAddress],
          ['I confirm authorization to publish this business and its portfolio',confirmed,setConfirmed]
        ].map(([label,value,update])=>(
          <label key={label} style={{
            display:'flex',gap:12,alignItems:'center',margin:'12px 0'
          }}>
            <input type="checkbox"
              style={{width:18,height:18}}
              checked={value}
              disabled={busy}
              onChange={e=>update(e.target.checked)}/>
            {label}
          </label>
        ))}

        <p>
          Private identity, insurance, licence and agreement
          documents are never included in this public profile.
        </p>

        <button className="button-primary" type="button"
          disabled={busy||(published&&!confirmed)}
          onClick={save}>
          Save visibility
        </button>
      </div>

      {error&&<p role="alert" className={styles.error}>{error}</p>}
      {message&&<p role="status">{message}</p>}
    </div>
  );
}