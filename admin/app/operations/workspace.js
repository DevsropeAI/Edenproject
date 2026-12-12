'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveOperation,checkContractorVisibility} from '../operations-actions';
import AdminSidebar,{AdminPageHeader} from '../admin-sidebar';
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
  const [page,setPage]=useState(1),[pageSize,setPageSize]=useState(10);
  const selected=records.find(r=>r.id===selectedId);
  const taskView=['tasks','schedule'].includes(view);
  const matches=r=>[r.title,r.customerName,r.contractorName,r.address,'#'+r.id].filter(Boolean).join(' ').toLowerCase().includes(search.toLowerCase());
  const visible=records.filter(r=>matches(r)&&(view==='leads'?r.stage==='lead':r.stage==='project')&&(filter==='all'||(filter==='unassigned'?!r.contractorId:filter==='assigned'?!!r.contractorId:closed(r))));
  const tasks=records.flatMap(record=>(record.tasks??[]).map(task=>({record,task}))).filter(({record,task})=>(matches(record)||task.title.toLowerCase().includes(search.toLowerCase()))&&(filter==='all'||task.status===filter)).sort((a,b)=>a.task.startsAt.localeCompare(b.task.startsAt));
  const results=taskView?tasks:visible;
  const pages=Math.max(1,Math.ceil(results.length/pageSize)),currentPage=Math.min(page,pages);
  const displayed=results.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const filters=taskView?{all:'All tasks',...statusLabels}:{all:'All',assigned:'Assigned',unassigned:'Unassigned',closed:'Completed / cancelled'};
  return <div className="shell">
    <AdminSidebar><nav aria-label="Operations"><a href="/">Dashboard</a><a href="/?section=ServiceRequests">Customer requests</a>
      {Object.entries(views).map(([key,label])=><a key={key} href={'/operations?view='+key} aria-current={view===key?'page':undefined}>{label}</a>)}
      <a href="/?section=Quotations">Quotations</a><a href="/?section=Contractors">Subcontractors</a><a href="/?section=Orders">Orders</a>
    </nav></AdminSidebar>
    <main className={styles.main}>
      <AdminPageHeader/>
      <div className={styles.metrics}>
        {[['Unassigned leads',records.filter(r=>r.stage==='lead'&&!r.contractorId&&!closed(r)).length],['Assigned leads',records.filter(r=>r.stage==='lead'&&r.contractorId&&!closed(r)).length],['Projects',records.filter(r=>r.stage==='project').length],['Open tasks',records.flatMap(r=>r.tasks??[]).filter(t=>!['completed','cancelled'].includes(t.status)).length]].map(([label,count],i)=><article key={label}><span className={styles.metricIcon}>{['↗','◎','▤','✓'][i]}</span><div><span>{label}</span><strong>{count}</strong></div></article>)}
      </div>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>{views[view]}</h2><p>{view==='leads'?'Manage customer requests, subcontractor assignments and project conversions.':view==='projects'?'Track assigned projects and organize the work ahead.':'Review scheduled work, instructions and task progress.'}</p></div><a className="button-primary" href="/?section=ServiceRequests">View customer requests</a></div>
        <div className={styles.viewTabs}>{Object.entries(views).map(([key,label])=><a key={key} href={'/operations?view='+key} aria-current={view===key?'page':undefined}>{label}</a>)}</div>
        <div className={styles.toolbar}><label>Search {views[view].toLowerCase()}<div className={styles.search}><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" placeholder="Search customer, subcontractor, address or #ID…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></div></label><div className={styles.resultCount}>{results.length} {taskView?'tasks':view} found<label>Show<select aria-label="Rows per page" value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);}}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</select></label></div></div>
        <div className={styles.filterBar} aria-label="Status filters">{Object.entries(filters).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setPage(1);}}>{label}</button>)}</div>
        <div className={styles.tableScroll}><table className={styles.table}>
          <thead><tr>{(taskView?['Task','Project','Subcontractor','Schedule','Status','']:['Request / project','Customer','Address','Subcontractor',view==='projects'?'Tasks':'Quotation','Status','']).map((label,i)=><th scope="col" key={i}>{label||<span className={styles.srOnly}>Actions</span>}</th>)}</tr></thead>
          <tbody>{!displayed.length&&<tr><td colSpan={taskView?6:7} className={styles.empty}><strong>No matching {taskView?'tasks':view}</strong><span>{taskView?'Open a project to schedule its first task.':'Try another search or status filter.'}</span></td></tr>}
            {taskView?displayed.map(({record,task})=><tr key={task.id}><td><strong>{task.title}</strong><span className={styles.secondary}>{task.instructions||'No additional instructions'}</span></td><td>{record.title}<span className={styles.secondary}>#{record.id}</span></td><td>{record.contractorName||'Not assigned'}</td><td><span>{date(task.startsAt,task.timeZone)}</span><span className={styles.secondary}>Until {date(task.endsAt,task.timeZone)} · {task.timeZone}</span></td><td><span className={styles.badge} data-status={task.status}>{statusLabels[task.status]}</span></td><td><a className={styles.rowAction} href={'/operations?view='+view+'&id='+record.id}>Manage <span aria-hidden="true">↗</span></a></td></tr>):displayed.map(record=><tr key={record.id}>
              <td><a className={styles.titleLink} href={'/operations?view='+view+'&id='+record.id}>{record.title}</a><span className={styles.secondary}>#{record.id} · {record.stage==='project'?'Project':'Customer request'}</span></td><td>{record.customerName}</td><td><span className={styles.address}>{record.address||'Not provided'}</span></td><td>{record.contractorName?<span className={styles.person}><span>{record.contractorName.slice(0,1)}</span>{record.contractorName}</span>:<span className={styles.secondary}>Not assigned</span>}</td><td>{record.stage==='project'?record.tasks.length+' tasks':<span className={styles.quotation}>{record.quotationStatus||'Not issued'}</span>}</td><td><span className={styles.badge} data-status={closed(record)?'cancelled':record.contractorId?'assigned':'unassigned'}>{closed(record)?record.status:record.stage==='project'?'Project':record.contractorId?'Assigned':'Unassigned'}</span></td><td><a className={styles.rowAction} href={'/operations?view='+view+'&id='+record.id}>Open <span aria-hidden="true">↗</span></a></td>
            </tr>)}
          </tbody>
        </table></div>
        <div className={styles.pagination}><span>{results.length?`${(currentPage-1)*pageSize+1}–${Math.min(currentPage*pageSize,results.length)} of ${results.length}`:'0 results'}</span><div><button type="button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>← Previous</button><span>{currentPage} / {pages}</span><button type="button" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>Next →</button></div></div>
      </section>
      {selected&&<><a className={styles.detailBackdrop} href={'/operations?view='+view} aria-label="Close record details"/><RecordDetail key={selected.id} record={selected} contractors={contractors} view={view}/></>}
    </main>
  </div>;
}

function RecordDetail({record,contractors,view}){
  const router=useRouter();
  const panel=useRef(null);
  useEffect(()=>{
    const previous=document.activeElement;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    panel.current?.focus();
    const keyboard=event=>{
      if(event.key==='Escape'){event.preventDefault();router.push('/operations?view='+view);}
      if(event.key!=='Tab')return;
      const focusable=Array.from(panel.current?.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')??[]).filter(el=>el.getClientRects().length&&!el.closest('fieldset:disabled'));
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown',keyboard);
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',keyboard);if(previous?.isConnected)previous.focus();};
  },[router,view]);
  const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState(null),[editing,setEditing]=useState(null);
  const [taskView,setTaskView]=useState('list'),[draftRevision,setDraftRevision]=useState(0);
  const version=useRef(record.version),taskForm=useRef(null);
  useEffect(()=>{version.current=Math.max(version.current,record.version);},[record.version]);
  function newTask(){setEditing(null);setDraftRevision(v=>v+1);requestAnimationFrame(()=>taskForm.current?.scrollIntoView({behavior:'smooth',block:'start'}));}
  const [zone,setZone]=useState('UTC');
  useEffect(()=>setZone(Intl.DateTimeFormat().resolvedOptions().timeZone),[]);

  async function save(body){
    setBusy(true);setFeedback(null);
    try{const result=await saveOperation(record.id,{version:version.current,...body});setFeedback(result);if(result.ok){if(Number.isInteger(result.version))version.current=result.version;setEditing(null);setDraftRevision(v=>v+1);router.refresh();}}
    catch{setFeedback({ok:false,message:'Could not save. Check your connection and retry.'});}
    finally{setBusy(false);}
  }
  async function submitTask(event){
    event.preventDefault();const form=new FormData(event.currentTarget);
    try{await save({action:'saveTask',...(editing?{taskId:editing.id}:{}),title:form.get('title'),instructions:form.get('instructions'),status:form.get('status'),startsAt:utcInput(form.get('startsAt')),endsAt:utcInput(form.get('endsAt')),timeZone:zone});}
    catch(error){setFeedback({ok:false,message:error.message});}
  }
  return <section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" className={styles.detail} aria-label="Selected record">
    <div className={styles.heading}><div><span className={styles.eyebrow}>{record.stage==='project'?'PROJECT':'LEAD'} #{record.id}</span><h2>{record.title}</h2></div><a href={'/operations?view='+view}>Close</a></div>
    <dl className={styles.facts}><div><dt>Customer</dt><dd>{record.customerName}</dd></div><div><dt>Subcontractor</dt><dd>{record.contractorName||'Not assigned'}{record.contractorEmail&&<small style={{display:'block',fontWeight:400}}>{record.contractorEmail}</small>}</dd></div><div><dt>Address</dt><dd>{record.address||'Not provided'}</dd></div><div><dt>Quotation</dt><dd>{record.quotationStatus||'Not issued'}</dd></div></dl>
    <a className={styles.link} href={'/?'+new URLSearchParams({section:record.contractorId?'Orders':'ServiceRequests',search:'#'+record.id})}>View full customer request, photos & quotation →</a>
    {feedback&&<p className={feedback.ok?styles.success:styles.error} role={feedback.ok?'status':'alert'}>{feedback.message}</p>}
    {record.contractorId&&<button type="button" className="button-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{setFeedback(await checkContractorVisibility(record.contractorId,record.id));}catch{setFeedback({ok:false,message:'Could not verify. Please retry.'});}finally{setBusy(false);}}}>Verify subcontractor visibility</button>}
    <p>Admin controls project conversion and scheduling independently of the booking and quotation status.</p>
    <fieldset disabled={busy} className={styles.fieldset}>
      {!record.contractorId?<form className={styles.form} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);save({action:'assign',contractorId:form.get('contractorId'),note:form.get('note')});}}>
        <h3>Assign lead to a subcontractor</h3><p>Assignment keeps this as a lead. Convert it separately when you are ready.</p>
        <label>Subcontractor<select name="contractorId" required defaultValue=""><option value="" disabled>Choose a subcontractor</option>{contractors.filter(c=>c.status==='Active').map(c=><option key={c.id} value={c.id}>{c.title} — {c.detail}</option>)}</select></label>
        <label>Assignment note<textarea name="note" maxLength={2000} rows={3}/></label>
        <button type="submit" className="button-primary">{busy?'Assigning…':'Assign lead'}</button>
      </form>:record.stage==='lead'?<form className={styles.form} onSubmit={e=>{e.preventDefault();save({action:'convert',projectName:new FormData(e.currentTarget).get('projectName')});}}>
        <h3>Convert lead to project</h3><p>The customer request, assigned subcontractor, files and history stay on this same record. Conversion does not accept the booking or change its price.</p>
        <label>Project name<input name="projectName" required maxLength={150} defaultValue={record.title}/></label>
        <button type="submit" className="button-primary">{busy?'Converting…':'Convert to project'}</button>
      </form>:<>
        <div className={styles.heading}><h3>Project tasks <small>({record.tasks.length})</small></h3><button type="button" className="button-primary" onClick={newTask}>+ New task</button></div><div className={styles.taskTabs}><button type="button" aria-pressed={taskView==='list'} onClick={()=>setTaskView('list')}>List</button><button type="button" aria-pressed={taskView==='board'} onClick={()=>setTaskView('board')}>Board</button><span>Multiple tasks per project</span></div>
        {record.tasks.length===0&&<p>No tasks scheduled yet.</p>}
        {taskView==='board'?<div className={styles.taskBoard}>{Object.entries(statusLabels).map(([status,label])=><section className={styles.boardColumn} key={status}><h4>{label} <span>{record.tasks.filter(t=>t.status===status).length}</span></h4>{record.tasks.filter(t=>t.status===status).map(task=><button className={styles.boardTask} type="button" key={task.id} onClick={()=>{setEditing(task);requestAnimationFrame(()=>taskForm.current?.scrollIntoView({behavior:'smooth'}));}}><strong>{task.title}</strong><small>{date(task.startsAt,task.timeZone)}</small><span>{record.contractorName}</span></button>)}</section>)}</div>:record.tasks.map(task=><article key={task.id} className={styles.taskCard}><div><strong>{task.title}</strong><p>{statusLabels[task.status]} · {date(task.startsAt,task.timeZone)} – {date(task.endsAt,task.timeZone)} ({task.timeZone})</p><p className={styles.instructions}>{task.instructions}</p></div><button type="button" onClick={()=>setEditing(task)}>Edit task</button></article>)}
        <form ref={taskForm} key={(editing?.id??'new')+':'+record.version+':'+draftRevision} className={styles.form} onSubmit={submitTask}>
          <h3>{editing?'Edit task':'New task'}</h3><p>Each new task is added to this project. Assigned to <strong>{record.contractorName}</strong>. Enter times in <strong>{zone}</strong>; schedules retain the time zone.</p>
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
