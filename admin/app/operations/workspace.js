'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveOperation} from '../operations-actions';
import styles from './workspace.module.css';

const views={leads:'Leads',projects:'Projects',tasks:'Tasks',schedule:'Schedule'};
const statusLabels={scheduled:'Scheduled',in_progress:'In progress',completed:'Completed',cancelled:'Cancelled'};
const closed=record=>['completed','cancelled'].includes(record.status);
function date(value,zone='UTC'){return new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));}
function localInput(value){if(!value)return '';const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function utcInput(value){const d=new Date(value);if(!Number.isFinite(d.getTime())||localInput(d.toISOString())!==value)throw Error('Choose a valid local date and time.');return d.toISOString();}

export default function OperationsWorkspace({records,contractors,view,selectedId}){
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const selected=records.find(r=>r.id===selectedId);
  const matches=r=>[r.title,r.customerName,r.contractorName,r.address,'#'+r.id].filter(Boolean).join(' ').toLowerCase().includes(search.toLowerCase());
  const visible=records.filter(r=>matches(r)&&(view==='leads'?r.stage==='lead':r.stage==='project')&&(filter==='all'||(filter==='unassigned'?!r.contractorId:filter==='assigned'?!!r.contractorId:closed(r))));
  const tasks=records.flatMap(record=>(record.tasks??[]).map(task=>({record,task}))).filter(({record,task})=>matches(record)&&(filter==='all'||task.status===filter)).sort((a,b)=>a.task.startsAt.localeCompare(b.task.startsAt));
  return <div className="shell">
    <aside><a className="brand" href="/" aria-label="Quality Copilot admin home"><img src="/brand/qualitycopilot-logo.png" alt="Quality Copilot" width={680} height={130}/><span>Admin</span></a>
      <nav aria-label="Operations"><a href="/">Dashboard</a><a href="/?section=ServiceRequests">Customer requests</a>
        {Object.entries(views).map(([key,label])=><a key={key} href={'/operations?view='+key} aria-current={view===key?'page':undefined}>{label}</a>)}
        <a href="/?section=Quotations">Quotations</a><a href="/?section=Contractors">Subcontractors</a><a href="/?section=Orders">Orders</a>
      </nav>
    </aside>
    <main className={styles.main}>
      <header className={styles.heading}><div><span className={styles.eyebrow}>ADMIN WORKSPACE</span><h1>{views[view]}</h1><p>Customer request → assigned lead → project → scheduled tasks</p></div><a className="button-secondary" href="/?section=ServiceRequests">View customer requests</a></header>
      <div className={styles.metrics}>
        {[['Unassigned leads',records.filter(r=>r.stage==='lead'&&!r.contractorId&&!closed(r)).length],['Assigned leads',records.filter(r=>r.stage==='lead'&&r.contractorId&&!closed(r)).length],['Projects',records.filter(r=>r.stage==='project').length],['Open tasks',records.flatMap(r=>r.tasks??[]).filter(t=>!['completed','cancelled'].includes(t.status)).length]].map(([label,count])=><article key={label}><span>{label}</span><strong>{count}</strong></article>)}
      </div>
      <div className={styles.toolbar}><label>Search<input type="search" placeholder="Customer, subcontractor, address or #ID" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Filter<select value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">All</option>{['tasks','schedule'].includes(view)?Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>):<><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option><option value="closed">Completed / cancelled</option></>}
      </select></label></div>
      {selected&&<RecordDetail key={selected.id} record={selected} contractors={contractors} view={view}/>}
      {['tasks','schedule'].includes(view)?<section className={styles.list} aria-label={views[view]}>
        {tasks.length===0&&<p>No matching tasks. Open a project to schedule its first task.</p>}
        {tasks.map(({record,task})=><article className={styles.taskCard} key={task.id}>
          <div><span className={styles.badge}>{statusLabels[task.status]}</span><h3>{task.title}</h3><p>{record.title} · #{record.id} · {record.contractorName}</p><p>{date(task.startsAt,task.timeZone)} – {date(task.endsAt,task.timeZone)} <strong>({task.timeZone})</strong></p>{task.instructions&&<p className={styles.instructions}>{task.instructions}</p>}</div>
          <a className="button-secondary" href={'/operations?view='+view+'&id='+record.id}>Open project / edit task</a>
        </article>)}
      </section>:<section className={styles.list} aria-label={views[view]}>
        {!visible.length&&<p>No matching {view}.</p>}
        {visible.map(record=><article className={styles.record} key={record.id}>
          <div><span className={styles.badge}>{record.stage==='project'?'Project':record.contractorId?'Assigned lead':'Awaiting assignment'}</span><h3>{record.title} <small>#{record.id}</small></h3><p>{record.customerName} · {record.address||'Address not provided'}</p><p>Subcontractor: <strong>{record.contractorName||'Not assigned'}</strong> · Booking: {record.status}</p>{record.stage==='project'&&<p>{record.tasks.length} tasks · Converted {date(record.convertedAt)}</p>}</div>
          <a className="button-primary" href={'/operations?view='+view+'&id='+record.id}>Open {record.stage}</a>
        </article>)}
      </section>}
    </main>
  </div>;
}

function RecordDetail({record,contractors,view}){
  const router=useRouter();
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState(null),[editing,setEditing]=useState(null);
  const [zone,setZone]=useState('UTC');
  useEffect(()=>setZone(Intl.DateTimeFormat().resolvedOptions().timeZone),[]);
  const readOnly=closed(record);
  async function save(body){
    setBusy(true);setFeedback(null);
    try{const result=await saveOperation(record.id,{version:record.version,...body});setFeedback(result);if(result.ok){setEditing(null);router.refresh();}}
    catch{setFeedback({ok:false,message:'Could not save. Check your connection and retry.'});}
    finally{setBusy(false);}
  }
  async function submitTask(event){
    event.preventDefault();const form=new FormData(event.currentTarget);
    try{await save({action:'saveTask',...(editing?{taskId:editing.id}:{}),title:form.get('title'),instructions:form.get('instructions'),status:form.get('status'),startsAt:utcInput(form.get('startsAt')),endsAt:utcInput(form.get('endsAt')),timeZone:zone});}
    catch(error){setFeedback({ok:false,message:error.message});}
  }
  return <section className={styles.detail} aria-label="Selected record">
    <div className={styles.heading}><div><span className={styles.eyebrow}>{record.stage==='project'?'PROJECT':'LEAD'} #{record.id}</span><h2>{record.title}</h2></div><a href={'/operations?view='+view}>Close</a></div>
    <dl className={styles.facts}><div><dt>Customer</dt><dd>{record.customerName}</dd></div><div><dt>Subcontractor</dt><dd>{record.contractorName||'Not assigned'}</dd></div><div><dt>Address</dt><dd>{record.address||'Not provided'}</dd></div><div><dt>Quotation</dt><dd>{record.quotationStatus||'Not issued'}</dd></div></dl>
    <a className={styles.link} href={'/?'+new URLSearchParams({section:record.contractorId?'Orders':'ServiceRequests',search:'#'+record.id})}>View full customer request, photos & quotation →</a>
    {feedback&&<p className={feedback.ok?styles.success:styles.error} role={feedback.ok?'status':'alert'}>{feedback.message}</p>}
    {readOnly&&<p>This booking is {record.status}. Its project and tasks are read-only.</p>}
    <fieldset disabled={busy||readOnly} className={styles.fieldset}>
      {!record.contractorId?<form className={styles.form} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);save({action:'assign',contractorId:form.get('contractorId'),note:form.get('note')});}}>
        <h3>Assign lead to a subcontractor</h3><p>Assignment keeps this as a lead. Convert it separately when you are ready.</p>
        <label>Subcontractor<select name="contractorId" required defaultValue=""><option value="" disabled>Choose a subcontractor</option>{contractors.filter(c=>c.status==='Active').map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label>Assignment note<textarea name="note" maxLength={2000} rows={3}/></label>
        <button type="submit" className="button-primary" disabled={!!record.quotationStatus&&record.quotationStatus!=='approved'}>{busy?'Assigning…':'Assign lead'}</button>
        {record.quotationStatus&&record.quotationStatus!=='approved'&&<p>The customer must approve the latest quotation before assignment.</p>}
      </form>:record.stage==='lead'?<form className={styles.form} onSubmit={e=>{e.preventDefault();save({action:'convert',projectName:new FormData(e.currentTarget).get('projectName')});}}>
        <h3>Convert lead to project</h3><p>The customer request, assigned subcontractor, files and history stay on this same record. Conversion does not accept the booking or change its price.</p>
        <label>Project name<input name="projectName" required maxLength={150} defaultValue={record.title}/></label>
        <button type="submit" className="button-primary" disabled={!!record.quotationStatus&&record.quotationStatus!=='approved'}>{busy?'Converting…':'Convert to project'}</button>
        {record.quotationStatus&&record.quotationStatus!=='approved'&&<p>The customer must approve the latest quotation before conversion.</p>}
      </form>:<>
        <div className={styles.heading}><h3>Project tasks</h3><span>{record.tasks.length} total</span></div>
        {record.tasks.length===0&&<p>No tasks scheduled yet.</p>}
        {record.tasks.map(task=><article key={task.id} className={styles.taskCard}><div><strong>{task.title}</strong><p>{statusLabels[task.status]} · {date(task.startsAt,task.timeZone)} – {date(task.endsAt,task.timeZone)} ({task.timeZone})</p><p className={styles.instructions}>{task.instructions}</p></div><button type="button" onClick={()=>setEditing(task)}>Edit task</button></article>)}
        <form key={(editing?.id??'new')+':'+record.version} className={styles.form} onSubmit={submitTask}>
          <h3>{editing?'Edit task':'Schedule a task'}</h3><p>Assigned to <strong>{record.contractorName}</strong>. Enter times in <strong>{zone}</strong>; schedules retain the time zone.</p>
          <label>Task title<input name="title" required maxLength={150} defaultValue={editing?.title??''}/></label>
          <label>Instructions<textarea name="instructions" maxLength={4000} rows={4} defaultValue={editing?.instructions??''}/></label>
          <div className={styles.dates}><label>Starts<input name="startsAt" type="datetime-local" required defaultValue={localInput(editing?.startsAt)}/></label><label>Ends<input name="endsAt" type="datetime-local" required defaultValue={localInput(editing?.endsAt)}/></label></div>
          <label>Status<select name="status" defaultValue={editing?.status??'scheduled'}>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          <div className={styles.buttons}><button type="submit" className="button-primary">{busy?'Saving…':editing?'Save task changes':'Create scheduled task'}</button>{editing&&<button type="button" onClick={()=>setEditing(null)}>Cancel editing</button>}</div>
        </form>
      </>}
    </fieldset>
  </section>;
}
