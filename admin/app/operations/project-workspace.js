'use client';
import TaskKanban from './task-kanban';
import {assignedDate,formatAssignedDate} from './task-date';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveOperation,checkContractorVisibility} from '../operations-actions';
import styles from './project-workspace.module.css';
import QuotationPanel from '../quotation-panel';
import LeadActivity from './lead-activity';
import ProjectOverview from './project-overview';

const statuses={scheduled:'Scheduled',in_progress:'In progress',completed:'Completed',cancelled:'Cancelled'};
const dates=(value,zone='UTC')=>value?new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value)):'—';


export default function ProjectWorkspace({record,contractors,services=[],view,tab}){
  const router=useRouter();
  const version=useRef(record.version);
  useEffect(()=>{version.current=Math.max(version.current,record.version);},[record.version]);
  const [feedback,setFeedback]=useState(null),[busy,setBusy]=useState(false),[editor,setEditor]=useState(null);
  const [search,setSearch]=useState(''),[status,setStatus]=useState('all');
  const [scheduleMode,setScheduleMode]=useState('timeline');
  const [customStatus,setCustomStatus]=useState(''),[statusColor,setStatusColor]=useState(record.statusColor??'#D6B34B');
  const tasks=record.tasks??[];
  const filtered=tasks.filter(task=>task.title.toLowerCase().includes(search.toLowerCase())&&(status==='all'||task.status===status));
  const href=section=>'/operations?'+new URLSearchParams({view,id:record.id,tab:section});
  async function save(body){
    setBusy(true);setFeedback(null);
    try{
      const result=await saveOperation(record.id,{version:version.current,...body});
      setFeedback(result);
      if(result.ok){if(Number.isInteger(result.version))version.current=result.version;setEditor(null);router.refresh();}
      return result;
    }catch{const result={ok:false,message:'Could not save. Please retry.'};setFeedback(result);return result;}
    finally{setBusy(false);}
  }
  function addTask(){setFeedback(null);setEditor('new');}
  const isProject=record.stage==='project';
  return <div className={`${styles.workspace} ${!isProject?styles.leadWorkspace:''}`}>
    <div className={styles.breadcrumb}><a href={'/operations?view='+view}>{view==='leads'?'Leads':'Projects'}</a><span>/</span><span>{record.title}</span></div>
    <div className={styles.projectHeader}><div><span className={styles.eyebrow}>{isProject?'PROJECT':'LEAD'} #{record.id}</span><h2>{record.title}</h2><p>{record.customerName} <span>·</span> {record.address||'Address not provided'}</p></div><span className={styles.stage} style={{borderLeft:'4px solid '+(record.statusColor||'#D6B34B')}}>{record.workflowStatus||(isProject?'Open':'New')}</span></div>
    <div style={{marginBottom:12}}><a href={'/time-clock?contractor='+encodeURIComponent(record.contractorId||'')}>View subcontractor work hours →</a></div><div className={styles.summary}><span><small>Subcontractor</small><strong>{record.contractorName||'Not assigned'}</strong><span>{record.contractorEmail}</span></span><span><small>Customer</small><strong>{record.customerName}</strong></span><span><small>Quotation</small><strong>{record.quotationStatus||'Not issued'}</strong></span><span><small>Tasks completed</small><strong>{tasks.filter(t=>t.status==='completed').length} / {tasks.length}</strong></span></div>
    {!isProject&&<nav className={styles.leadActions} aria-label="Lead tools"><div><h3>Take the next step</h3><p>Review the request, prepare an estimate and assign the right professional.</p></div><a href={href('estimates')}>▤ <span>Estimates</span></a><a href={href('tasks')}>☷ <span>Tasks</span></a><a href={'/?'+new URLSearchParams({section:record.contractorId?'Orders':'ServiceRequests',search:'#'+record.id})}>▧ <span>Files & request</span></a><a href="#lead-assignment">↗ <span>{record.contractorId?'Convert to project':'Assign professional'}</span></a></nav>}
    <nav className={isProject?styles.projectActivity:styles.leadActions} aria-label="Activity"><a href={href('notes')}>Notes ({record.notes?.length??0})</a><a href={href('calls')}>Call logs ({record.callLogs?.length??0})</a></nav>
    {feedback&&<p className={feedback.ok?styles.success:styles.error} role={feedback.ok?'status':'alert'}>{feedback.message}</p>}
    {['notes','calls'].includes(tab)?<LeadActivity key={tab} record={record} kind={tab} busy={busy} onSave={save}/>:<>
    {tab==='estimates'?<section className={styles.card}><h3>Estimates</h3><QuotationPanel records={[{...record.request,id:record.id,title:record.title,version:record.version,status:record.status,assigned:!!record.contractorId,customerQuotation:record.customerQuotation}]} services={services}/></section>:tab==='overview'&&isProject?<ProjectOverview record={record} busy={busy} onSave={save} onAddTask={addTask} onEditTask={setEditor} href={href}/>:tab==='overview'?<div className={styles.overview}>
      <section className={styles.card}><h3>{isProject?'Project overview':'Lead overview'}</h3><dl><dt>Location</dt><dd>{record.address||'Not provided'}</dd><dt>Assigned subcontractor</dt><dd>{record.contractorName||'Not assigned'}<small>{record.contractorEmail}</small></dd><dt>Customer</dt><dd>{record.customerName}</dd><dt>Quotation status</dt><dd>{record.quotationStatus||'Not issued'}</dd></dl><a href={'/?'+new URLSearchParams({section:record.contractorId?'Orders':'ServiceRequests',search:'#'+record.id})}>View full request, photos & quotation ↗</a></section>
      <section className={styles.card}><div className={styles.cardHeading}><h3>Upcoming tasks</h3><a href={href('tasks')}>View all</a></div>{tasks.filter(t=>!['completed','cancelled'].includes(t.status)).sort((a,b)=>(assignedDate(a)||'9999-99-99').localeCompare(assignedDate(b)||'9999-99-99')).slice(0,4).map(task=><button className={styles.upcoming} type="button" key={task.id} onClick={()=>setEditor(task)}><span className={styles.dot}/><span><strong>{task.title}</strong><small>{formatAssignedDate(task)}</small></span><span>↗</span></button>)}{!tasks.length&&<div className={styles.empty}><strong>No tasks yet</strong><span>Create tasks to organize this project.</span>{isProject&&<button className="button-primary" type="button" onClick={addTask}>+ New task</button>}</div>}</section>
      <section className={styles.card}><h3>Workflow status</h3><form className={styles.smallForm} onSubmit={e=>{e.preventDefault();save({action:'setStatus',status:customStatus||new FormData(e.currentTarget).get('workflowStatus'),color:statusColor});}}><label>Status<select name="workflowStatus" key={record.workflowStatus} defaultValue={record.workflowStatus||(isProject?'Open':'New')}>{[...new Set([...(isProject?['Open','Permitting','Site Prep','Framing','In Progress','Completed']:['New','Contacted','Connected','Estimate Sent','Won','Lost']),...(record.statusOptions??[]),record.workflowStatus].filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select></label><label>Custom status<input maxLength={60} value={customStatus} onChange={e=>setCustomStatus(e.target.value)} placeholder="Or enter a new status"/></label><label>Color<input type="color" value={statusColor} onChange={e=>setStatusColor(e.target.value)}/></label><button disabled={busy} className="button-primary">Save status</button></form></section><section id="lead-assignment" className={styles.card}><h3>{!record.contractorId?'Assign subcontractor':!isProject?'Convert to project':'Project access'}</h3>
        {!record.contractorId?<form className={styles.smallForm} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save({action:'assign',contractorId:f.get('contractorId'),note:f.get('note')});}}><label>Subcontractor<select required name="contractorId" defaultValue=""><option value="" disabled>Select subcontractor</option>{contractors.filter(c=>c.status==='Active').map(c=><option key={c.id} value={c.id}>{c.title} — {c.detail}</option>)}</select></label><label>Assignment note<textarea name="note" rows={3} maxLength={2000}/></label><button disabled={busy} className="button-primary">Assign lead</button></form>:!isProject?<form className={styles.smallForm} onSubmit={e=>{e.preventDefault();save({action:'convert',projectName:new FormData(e.currentTarget).get('projectName')});}}><p>Keep the request, subcontractor, quotation and history together in one project.</p><label>Project name<input name="projectName" defaultValue={record.title} required maxLength={150}/></label><button disabled={busy} className="button-primary">Convert to project</button></form>:<><p>Confirm which subcontractor account can see this project and its tasks.</p><button type="button" className="button-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{setFeedback(await checkContractorVisibility(record.contractorId,record.id));}catch{setFeedback({ok:false,message:'Could not verify access.'});}finally{setBusy(false);}}}>Verify subcontractor visibility</button></>}
      </section>
    </div>:<section className={styles.taskPanel}>
      <div className={styles.panelHeading}><div><h3>{tab==='board'?'Task board':tab==='schedule'?'Project schedule':'Project tasks'}</h3><p>{tasks.length} tasks · {record.contractorName||'Subcontractor not assigned'}</p></div><button type="button" className="button-primary" disabled={!isProject} onClick={addTask}>+ New task</button></div>
      {!isProject&&<p className={styles.notice}>Assign this lead and convert it to a project from Overview to begin scheduling tasks.</p>}
      <div className={styles.toolbar}><label className={styles.search}><span aria-hidden="true">⌕</span><input type="search" placeholder="Search tasks…" aria-label="Search project tasks" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Status<select aria-label="Task status filter" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><div className={styles.switcher}><a href={href('tasks')} aria-current={tab==='tasks'?'page':undefined}>List</a><a href={href('board')} aria-current={tab==='board'?'page':undefined}>Board</a><a href={href('schedule')} aria-current={tab==='schedule'?'page':undefined}>Schedule</a></div></div>
      {tab==='board'?<TaskKanban entries={filtered.map(task=>({task,record}))} busy={busy} onOpen={setEditor} onAdd={key=>{setFeedback(null);setEditor({new:true,status:key});}} onMove={(task,status)=>save({...task,action:'saveTask',taskId:task.id,status})}/>:tab==='schedule'?<><div className={styles.timelineControls}><button type="button" onClick={()=>setScheduleMode('timeline')} aria-pressed={scheduleMode==='timeline'}>Timeline</button><button type="button" onClick={()=>setScheduleMode('agenda')} aria-pressed={scheduleMode==='agenda'}>Agenda</button></div>{scheduleMode==='timeline'?<ProjectTimeline tasks={filtered} onEdit={setEditor}/>:<div className={styles.agenda}>{[...filtered].sort((a,b)=>(assignedDate(a)||'9999-99-99').localeCompare(assignedDate(b)||'9999-99-99')).map(task=><button type="button" className={styles.agendaItem} key={task.id} onClick={()=>setEditor(task)}><div className={styles.agendaDate}>{formatAssignedDate(task)}</div><span className={styles.dot} data-status={task.status}/><div><strong>{task.title}</strong><small>{task.endsAt?'Legacy deadline: '+dates(task.endsAt,task.timeZone)+' · ':''}{record.contractorName}</small></div><span className={styles.badge}>{statuses[task.status]}</span></button>)}{!filtered.length&&<Empty onAdd={isProject?addTask:null}/>}</div>}</>:<div className={styles.tableScroll}><table className={styles.table}><thead><tr><th>Task</th><th>Assignee</th><th>Assigned date</th><th>Created</th><th>Status</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>{filtered.map(task=><tr key={task.id}><td><button type="button" className={styles.taskTitle} onClick={()=>setEditor(task)}>{task.title}</button>{task.instructions&&<small className={styles.description}>{task.instructions}</small>}</td><td><span className={styles.person}><span className={styles.avatar}>{(record.contractorName||'S').slice(0,1)}</span>{record.contractorName}</span></td><td><strong>{formatAssignedDate(task)}</strong>{task.endsAt&&<small>Legacy deadline: {dates(task.endsAt,task.timeZone)}</small>}</td><td>{dates(task.createdAt,task.timeZone)}</td><td><span className={styles.badge} data-status={task.status}>{statuses[task.status]}</span></td><td><button type="button" className={styles.edit} onClick={()=>setEditor(task)}>Edit</button></td></tr>)}</tbody></table>{!filtered.length&&<Empty onAdd={isProject?addTask:null}/>}</div>}
    </section>}
    </>}
    {editor&&<TaskEditor key={typeof editor==='object'&&!editor.new?editor.id:'new'} task={typeof editor==='object'?editor:null} record={record} busy={busy} onClose={()=>setEditor(null)} onSave={save}/>}
  </div>;
}
function Empty({onAdd}){return <div className={styles.empty}><span className={styles.emptyIcon}>☷</span><strong>No tasks to display</strong><span>Add your first task or adjust the filters.</span>{onAdd&&<button type="button" className="button-primary" onClick={onAdd}>+ New task</button>}</div>;}
function TaskEditor({task,record,busy,onClose,onSave}){
  const dialog=useRef(null);const [zone,setZone]=useState('UTC'),[error,setError]=useState('');
  const editing=task&&!task.new;
  const existingDate=editing?assignedDate(task):'';
  useEffect(()=>{const previous=document.activeElement;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current.showModal();setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);return()=>{document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};},[]);
  async function submit(e){
    e.preventDefault();
    setError('');
    const f=new FormData(e.currentTarget);
    const workDate=f.get('workDate');

    if(typeof workDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(workDate)){
      setError('Choose an assigned date.');
      return;
    }

    const sameLegacyDate=editing&&workDate===existingDate;

    try{
      const result=await onSave({
        action:'saveTask',
        ...(editing?{taskId:task.id}:{}),
        title:f.get('title'),
        workDate,
        instructions:f.get('instructions'),
        phase:f.get('phase'),
        status:f.get('status'),
        startsAt:sameLegacyDate?task.startsAt??null:null,
        endsAt:sameLegacyDate?task.endsAt??null:null,
        timeZone:editing?task.timeZone||zone:zone
      });

      if(!result.ok)setError(result.message);
    }catch(e){
      setError(e.message);
    }
  }
  return <dialog ref={dialog} className={styles.taskEditor} aria-labelledby="task-editor-heading" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onClick={e=>{if(e.target===dialog.current&&!busy){const box=dialog.current.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right)onClose();}}}>
    <div className={styles.editorHeading}><div><span>TASK DETAILS</span><h3 id="task-editor-heading">{editing?'Edit task':'New task'}</h3></div><button type="button" onClick={onClose} disabled={busy} aria-label="Close task editor">×</button></div>
    <form onSubmit={submit} className={styles.editorForm}><fieldset disabled={busy}><label>Subject<input name="title" required maxLength={150} defaultValue={editing?task.title:''} placeholder="What needs to be done?" autoFocus/></label><label>Project<input value={record.title} readOnly/></label><label>Assigned to<input value={[record.contractorName,record.contractorEmail].filter(Boolean).join(' · ')} readOnly/></label><label>Status<select name="status" defaultValue={task?.status??'scheduled'}>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Assigned date<input name="workDate" type="date" required defaultValue={existingDate}/></label><p className={styles.timezone}>The contractor will see this task under Today when the assigned date arrives.</p>{editing&&(task.startsAt||task.endsAt)&&<p className={styles.timezone}>This task has an existing time range. Changing its assigned date will replace that range with a date-only assignment.</p>}<p className={styles.timezone}>Created: {task?.createdAt?dates(task.createdAt,zone):'Automatically recorded when saved'}</p><label>Schedule phase<input name="phase" maxLength={100} defaultValue={task?.phase??'General'} placeholder="e.g. Site preparation"/></label><label>Description<textarea name="instructions" rows={5} maxLength={4000} defaultValue={editing?task.instructions:''} placeholder="Add instructions for the subcontractor…"/></label></fieldset>{error&&<p role="alert" className={styles.error}>{error}</p>}<div className={styles.editorFooter}><button type="button" className="button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="button-primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':'Create task'}</button></div></form>
  </dialog>;
}


function DatedProjectTimeline({tasks,onEdit}){
  const undated=tasks.filter(t=>!t.startsAt||!t.endsAt);
  tasks=tasks.filter(t=>t.startsAt&&t.endsAt);
  if(!tasks.length&&undated.length)return <div className={styles.empty}><strong>No dated tasks yet</strong><span>Tasks without start and end times remain in the task list and board.</span></div>;
  if(!tasks.length)return <Empty/>;
  const day=86400000;
  const first=Math.floor(Math.min(...tasks.map(t=>Date.parse(t.startsAt)))/day)*day;
  const last=Math.max(...tasks.map(t=>Date.parse(t.endsAt)));
  const days=Math.min(90,Math.max(14,Math.ceil((last-first)/day)+2));
  const width=days*48;
  const phases=[...new Set(tasks.map(t=>t.phase||'General'))];
  return <div className={styles.timelineScroll}><div className={styles.timeline} style={{minWidth:width+220}}><div className={styles.timelineRow}><strong className={styles.timelineLabel}>Schedule items</strong><div className={styles.timelineDates} style={{width}}>{Array.from({length:days},(_,i)=>{const d=new Date(first+i*day);return <span key={i}><small>{d.toLocaleDateString('en-CA',{month:'short',timeZone:'UTC'})}</small>{d.getUTCDate()}</span>;})}</div></div>{phases.map((phase,index)=><section key={phase}><div className={styles.phaseRow}>{phase} <small>{tasks.filter(t=>(t.phase||'General')===phase).length} items</small></div>{tasks.filter(t=>(t.phase||'General')===phase).map(task=>{const start=Math.max(0,(Date.parse(task.startsAt)-first)/day*48),duration=Math.max(14,(Date.parse(task.endsAt)-Date.parse(task.startsAt))/day*48);return <div className={styles.timelineRow} key={task.id}><button className={styles.timelineLabel} type="button" onClick={()=>onEdit(task)}>{task.title}</button><div className={styles.timelineTrack} style={{width}}><button type="button" onClick={()=>onEdit(task)} className={styles.timelineBar} style={{left:Math.min(start,width-12),width:Math.min(duration,width-Math.min(start,width-12)),background:['#a3e5e9','#f7d67b','#e5b2a9','#c7b7ec'][index%4]}} title={task.title+' · '+dates(task.startsAt,task.timeZone)+' – '+dates(task.endsAt,task.timeZone)}><span>{task.title}</span></button></div></div>;})}</section>)}</div><p className={styles.timelineHint}>Timeline dates use UTC. Open an item to edit exact local times. Showing up to 90 days from the earliest task.</p></div>;
}

function ProjectTimeline({tasks,onEdit}){const dated=tasks.filter(t=>t.startsAt&&t.endsAt),other=tasks.filter(t=>!t.startsAt||!t.endsAt);return <>{dated.length>0&&<DatedProjectTimeline tasks={dated} onEdit={onEdit}/>}<div className={styles.agenda}>{other.length>0&&<p className={styles.timelineHint}>Date-only assignments and other scheduled tasks</p>}{other.map(task=><button key={task.id} type="button" className={styles.agendaItem} onClick={()=>onEdit(task)}><strong>{task.title}</strong><span>{task.workDate||'Work date not set'}</span><small>{statuses[task.status]}</small></button>)}{!tasks.length&&<Empty/>}</div></>;}
