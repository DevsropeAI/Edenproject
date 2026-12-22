'use client';
import {useEffect,useRef,useState} from 'react';
import {importServiceList,saveCatalogService} from './actions';
import ServiceImageInput from './service-image-input';
import styles from './service-catalog.module.css';

const imagePath = url => url?.startsWith('/api/service-images/') ? url.replace('/api/','/') : url;
const icons=[
  ['','Default',''],['electrical','Electrical','⚡'],['hvac','HVAC','◉'],['tools','Handyman','⚒'],
  ['landscaping','Landscaping','♣'],['cleaning','Cleaning','✧'],['pool','Pool','♒'],
  ['appliance','Appliances','▣'],['plumbing','Plumbing','⚙'],['contractor','Contractor','▤'],
  ['carpet','Carpet','▧'],['garage','Garage','⌂'],['chimney','Chimney','▦'],['pest','Pest control','◎'],
  ['windows','Windows','⊞'],['washing','Washing','◈'],['snow','Snow','❄'],['painting','Painting','◐'],['shop','Shop','▰']
];
function IconOptions(){
  return icons.map(([key,label,preview])=><option value={key} key={key}>{preview} {label}</option>);
}
function ServiceImport({complete}){
  const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function load(event){
    const file=event.target.files?.[0];event.target.value='';
    if(!file)return;
    setError('');setRows([]);
    try{
      if(file.size>100_000)throw Error('Choose a TXT file under 100 KB.');
      const lines=(await file.text()).replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      if(!lines.length||lines.length>200||lines.some(title=>title.length>80))throw Error('Use 1 to 200 services, one name per line, up to 80 characters each.');
      setRows(lines.map(title=>({title,iconKey:''})));
    }catch(error){setError(error.message);}
  }
  async function save(){
    setBusy(true);setError('');
    try{
      const result=await importServiceList(rows);
      if(!result.ok)throw Error(result.message);
      setRows([]);complete(result.added+' services added. '+result.skipped+' duplicates skipped.');
    }catch(error){setError(error.message);}
    finally{setBusy(false);}
  }
  return <details className="record">
    <summary>Import services from TXT</summary>
    <p>One service name per line. Choose an icon for each service before importing.</p>
    <label>Services TXT <input type="file" accept=".txt,text/plain" disabled={busy} onChange={load}/></label>
    {error&&<p role="alert">{error}</p>}
    {rows.length>0&&<>
      <ul className={styles.list}>{rows.map((row,index)=><li key={index}>
        <label>{row.title} <select aria-label={'Icon for '+row.title} value={row.iconKey} disabled={busy}
          onChange={event=>setRows(rows.map((value,i)=>i===index?{...value,iconKey:event.target.value}:value))}><IconOptions/></select></label>
      </li>)}</ul>
      <button type="button" disabled={busy} onClick={save}>{busy?'Importing…':'Import services'}</button>
    </>}
  </details>;
}

export default function ServiceCatalog({records}) {
  const [editor,setEditor]=useState(null),[notice,setNotice]=useState('');
  return <>
    <div className={styles.toolbar}><span>{records.length} {records.length===1?'service':'services'}</span>
      <button type="button" onClick={()=>setEditor({record:null})}>+ Add Service</button></div>
    {notice&&<p role="status">{notice}</p>}
    <ServiceImport complete={setNotice}/>
    {!records.length&&<p>No matching services.</p>}
    <ul className={styles.list}>{records.map(record=><li key={record.id} className={styles.row}>
      <div className={styles.identity}>
        {record.imageUrl&&<img src={imagePath(record.imageUrl)} alt=""/>}
        {!!record.iconKey&&<span aria-hidden="true">{icons.find(([key])=>key===record.iconKey)?.[2]}</span>}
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
        <label>Service icon<select name="iconKey" defaultValue={record?.iconKey??''}><IconOptions/></select></label>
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
