'use client';
import {useEffect,useRef,useState} from 'react';
import {saveCatalogService} from './actions';
import ServiceImageInput from './service-image-input';
import styles from './service-catalog.module.css';

const imagePath = url => url?.startsWith('/api/service-images/') ? url.replace('/api/','/') : url;

export default function ServiceCatalog({records}) {
  const [editor,setEditor]=useState(null),[notice,setNotice]=useState('');
  return <>
    <div className={styles.toolbar}><span>{records.length} {records.length===1?'service':'services'}</span>
      <button type="button" onClick={()=>setEditor({record:null})}>+ Add Service</button></div>
    {notice&&<p role="status">{notice}</p>}
    {!records.length&&<p>No matching services.</p>}
    <ul className={styles.list}>{records.map(record=><li key={record.id} className={styles.row}>
      <div className={styles.identity}>
        {record.imageUrl&&<img src={imagePath(record.imageUrl)} alt=""/>}
        <div><h3>{record.title}</h3><a href={'/services/'+record.id+'/questions'}>Booking questions</a></div>
      </div>
      <span className={styles.badge} data-active={record.status==='Active'}>{record.status}</span>
      <button className="button-secondary" type="button" aria-label={'Edit '+record.title} onClick={()=>setEditor({record})}>Edit</button>
    </li>)}</ul>
    {editor&&<ServiceDialog record={editor.record} close={()=>setEditor(null)} complete={message=>{setNotice(message);setEditor(null);}}/>}
  </>;
}

function ServiceDialog({record,close,complete}){
  const dialog=useRef(null),inFlight=useRef(false);
  const [busy,setBusy]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const element=dialog.current;element.showModal();return ()=>element.close();},[]);
  async function submit(operation,form){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{
      const result=await saveCatalogService(record?.id??null,operation,form);
      if(!result.ok){setError(result.message);return;}
      complete(operation==='delete'?'Service deleted.':record?'Service updated.':'Service added.');
    }catch{setError('Could not complete the request. Please try again.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="service-dialog-title" onCancel={e=>{e.preventDefault();if(!inFlight.current)close();}}>
    <div className={styles.title}><h2 id="service-dialog-title">{confirmDelete?'Delete service?':record?'Edit Service':'Add Service'}</h2>
      <button className="button-secondary" onClick={close} disabled={busy} type="button" aria-label="Close dialog">×</button></div>
    {error&&<p className={styles.error} role="alert">{error}</p>}
    <form hidden={confirmDelete} onSubmit={event=>{event.preventDefault();void submit('save',new FormData(event.currentTarget));}}>
      <fieldset disabled={busy} className={styles.fields}>
        <label>Service name<input name="title" maxLength={80} required defaultValue={record?.title??''} autoFocus/></label>
        <label>Picture <span>(optional)</span><ServiceImageInput imageUrl={imagePath(record?.imageUrl)}/></label>
        <label>Status<select name="status" defaultValue={record?.status??'Active'}><option>Active</option><option>Inactive</option></select></label>
        <div className={styles.footer}>
          {record&&<button type="button" className={styles.danger} onClick={()=>{setError('');setConfirmDelete(true);}}>Delete</button>}
          <button type="button" className="button-secondary" onClick={close}>Cancel</button>
          <button type="submit">{busy?'Saving…':'Save'}</button>
        </div>
      </fieldset>
    </form>
    {confirmDelete&&<><p>Remove <strong>{record.title}</strong> from the catalog? Existing bookings and records will be kept.</p>
      <div className={styles.footer}><button type="button" className="button-secondary" disabled={busy} onClick={()=>{setConfirmDelete(false);setError('');}}>Back</button>
        <button type="button" className={styles.danger} disabled={busy} onClick={()=>submit('delete')}>{busy?'Deleting…':'Delete service'}</button></div></>}
  </dialog>;
}
