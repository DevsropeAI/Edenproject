'use client';

import {useState,useEffect} from 'react';
import {portfolioAction} from '../../portfolio-actions';
import styles from './portfolio-editor.module.css';

const empty={
  kind:'credential',
  title:'',
  issuer:'',
  description:'',
  issuedDate:'',
  publicLink:''
};

const labels={
  credential:'Professional credential',
  award:'Award',
  badge:'Badge'
};

export default function PortfolioCredentials({
  contractorId,onBusyChange
}){
  const [items,setItems]=useState([]);
  const [form,setForm]=useState(empty);
  const [editing,setEditing]=useState(null);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    onBusyChange?.(busy);
    return ()=>onBusyChange?.(false);
  },[busy,onBusyChange]);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  function set(key,value){
    setForm(previous=>({
      ...previous,[key]:value
    }));
  }

  async function load(){
    const result=await portfolioAction(
      contractorId,'listCredentials'
    );

    if(!result.ok)throw Error(result.message);

    setItems(result.data.credentials);
    setReady(true);
  }

  useEffect(()=>{
    let alive=true;

    portfolioAction(contractorId,'listCredentials')
      .then(result=>{
        if(!alive)return;

        if(!result.ok){
          setError(result.message);
          return;
        }

        setItems(result.data.credentials);
        setReady(true);
      })
      .catch(()=>{
        if(alive)setError('Could not load credentials.');
      });

    return ()=>{alive=false;};
  },[contractorId]);

  async function save(event){
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try{
      const result=await portfolioAction(
        contractorId,'saveCredential',editing,form
      );

      if(!result.ok)throw Error(result.message);

      setForm(empty);
      setEditing(null);

      await load();
      setMessage('Credential saved.');

    }catch(error){
      setError(error.message);
    }finally{
      setBusy(false);
    }
  }

  async function remove(id){
    if(!window.confirm('Remove this public credential?'))return;

    setBusy(true);
    setError('');
    setMessage('');

    try{
      const result=await portfolioAction(
        contractorId,'deleteCredential',id
      );

      if(!result.ok)throw Error(result.message);

      if(editing===id){
        setForm(empty);
        setEditing(null);
      }

      await load();
      setMessage('Credential removed.');

    }catch(error){
      setError(error.message);
    }finally{
      setBusy(false);
    }
  }

  return (
    <div className={styles.section}>
      <h3>Credentials & awards</h3>

      <p>
        Add professional achievements intended for the public
        business profile. Do not include private verification
        documents or personal identification information.
      </p>

      {error&&<p role="alert" className={styles.error}>{error}</p>}
      {message&&<p role="status">{message}</p>}
      {!ready&&!error&&<p>Loading credentials…</p>}

      {!ready&&error&&(
        <button type="button"
          onClick={()=>load().catch(e=>setError(e.message))}>
          Retry
        </button>
      )}

      {ready&&<>
        <form onSubmit={save}>
          <div className={styles.fields}>
            <label>
              Type
              <select
                value={form.kind}
                onChange={e=>set('kind',e.target.value)}>
                {Object.entries(labels).map(([key,label])=>(
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>

            <label>
              Title
              <input required maxLength={180}
                value={form.title}
                onChange={e=>set('title',e.target.value)}
              />
            </label>

            <label>
              Issuing organization
              <input maxLength={180}
                value={form.issuer}
                onChange={e=>set('issuer',e.target.value)}
              />
            </label>

            <label>
              Issue date
              <input type="date"
                value={form.issuedDate}
                onChange={e=>set('issuedDate',e.target.value)}
              />
            </label>

            <label className={styles.full}>
              Public verification website (optional)
              <input type="url" maxLength={500}
                value={form.publicLink}
                onChange={e=>set('publicLink',e.target.value)}
              />
            </label>

            <label className={styles.full}>
              Description
              <textarea rows={3} maxLength={3000}
                value={form.description}
                onChange={e=>set('description',e.target.value)}
              />
            </label>
          </div>

          <div className={styles.actions}>
            <button type="submit"
              className="button-primary" disabled={busy}>
              {editing?'Save changes':'Add credential'}
            </button>

            {editing&&(
              <button type="button"
                onClick={()=>{
                  setEditing(null);
                  setForm(empty);
                }}>
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className={styles.projects}>
          {items.map(item=>(
            <article key={item.id} className={styles.project}>
              <div className={styles.projectBody}>
                <small>{labels[item.kind]}</small>
                <h4>{item.title}</h4>
                <p>{item.issuer}</p>
                <small>{item.issuedDate}</small>
                <p>{item.description}</p>

                {item.publicLink&&(
                  <a href={item.publicLink}
                    target="_blank" rel="noopener noreferrer">
                    Visit website
                  </a>
                )}

                <div className={styles.actions}>
                  <button type="button" disabled={busy}
                    onClick={()=>{
                      setEditing(item.id);
                      setForm({
                        kind:item.kind,
                        title:item.title,
                        issuer:item.issuer??'',
                        description:item.description??'',
                        issuedDate:item.issuedDate??'',
                        publicLink:item.publicLink??''
                      });
                    }}>
                    Edit
                  </button>

                  <button type="button" disabled={busy}
                    onClick={()=>remove(item.id)}>
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {!items.length&&(
          <div className={styles.empty}>
            No public credentials added yet.
          </div>
        )}
      </>}
    </div>
  );
}