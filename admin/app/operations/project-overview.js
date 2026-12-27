'use client';
import {useState} from 'react';
import {assignedDate,formatAssignedDate} from './task-date';
import styles from './project-overview.module.css';

export default function ProjectOverview({record,busy,onSave,onAddTask,onEditTask,href}){
  const [period,setPeriod]=useState('today');
  const tasks=record.tasks??[],open=tasks.filter(t=>!['completed','cancelled'].includes(t.status));
  const today=new Date();today.setHours(0,0,0,0);
  const end=new Date(today);end.setDate(end.getDate()+(period==='today'?1:period==='week'?7:14));
  const start=new Date(today);if(period==='next')start.setDate(start.getDate()+7);
  const day=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const upcoming=open.filter(t=>{const date=assignedDate(t);return date&&date>=day(start)&&date<day(end);}).sort((a,b)=>assignedDate(a).localeCompare(assignedDate(b)));
  const requestHref='/?'+new URLSearchParams({section:record.contractorId?'Orders':'ServiceRequests',search:'#'+record.id});
  const activity=[...(record.notes??[]).map(n=>({...n,label:'Note added',href:href('notes')})),...(record.callLogs??[]).map(n=>({...n,label:'Call logged',href:href('calls')})),...tasks.map(t=>({id:'task-'+t.id,createdAt:t.updatedAt??t.createdAt,label:`Task: ${t.title}`,href:href('tasks')}))].filter(x=>x.createdAt).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,12);
  return <div className={styles.layout}><div className={styles.content}>
    <section className={styles.card}><header><h3>Upcoming</h3><a href={href('schedule')}>Full schedule →</a></header><div className={styles.tabs}>{[['today','Today'],['week','Next 7 days'],['next','Following 7 days']].map(([key,label])=><button key={key} type="button" aria-pressed={period===key} onClick={()=>setPeriod(key)}>{label}</button>)}</div>{upcoming.length?upcoming.map(t=><button type="button" className={styles.task} key={t.id} onClick={()=>onEditTask(t)}><strong>{t.title}</strong><span>{formatAssignedDate(t)}</span></button>):<div className={styles.empty}><strong>No upcoming tasks in this period</strong><p>Scheduled project tasks will appear here.</p><button type="button" onClick={onAddTask}>Create a task</button></div>}</section>
    <section className={styles.card}><header><h3>Files & Photos</h3></header><a className={styles.fileLink} href={requestHref}><strong>View request files & photos ↗</strong><span>Open the original customer request and its attachments.</span></a></section>
    <section className={styles.card}><header><h3>Tasks</h3><a href={href('tasks')}>View all →</a></header><p>{tasks.filter(t=>t.status==='completed').length} of {tasks.length} completed</p>{open.slice(0,4).map(t=><button className={styles.task} type="button" key={t.id} onClick={()=>onEditTask(t)}><strong>{t.title}</strong><span>{t.status.replaceAll('_',' ')}</span></button>)}<button type="button" onClick={onAddTask}>+ New task</button></section>
    <section className={styles.card}><header><h3>Estimates</h3><a href={href('estimates')}>Open estimates →</a></header><p>{record.quotationStatus?'Quotation status: '+record.quotationStatus:'No estimate issued yet.'}</p></section>
    <section className={styles.card}><header><h3>Recent activity</h3></header><p>Latest notes, calls and task updates.</p>{activity.length?activity.map(a=><a className={styles.activity} key={a.id} href={a.href}><strong>{a.label}</strong><time>{new Date(a.createdAt).toLocaleString()}</time></a>):<p>No recorded activity yet.</p>}</section>
  </div><aside className={styles.details} aria-label="Project details">
    <section className={styles.card}><h3>Project status</h3><form onSubmit={e=>{e.preventDefault();onSave({action:'setStatus',status:new FormData(e.currentTarget).get('status'),color:record.statusColor||'#D6B34B'});}}><label>Status<select key={record.workflowStatus} name="status" defaultValue={record.workflowStatus||'Open'}>{[...new Set(['Open','In Progress','Completed','Closed',...(record.statusOptions??[]),record.workflowStatus].filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select></label><button disabled={busy}>Save status</button></form></section>
    <section className={styles.card}><header><h3>Project location</h3><a href={requestHref}>View request</a></header><p>{record.address||'No location provided.'}</p></section>
    <section className={styles.card}><h3>Client details</h3><div className={styles.person}><span>{(record.customerName||'C').slice(0,1)}</span><strong>{record.customerName}</strong></div>{record.request?.contactPhone&&<p>{record.request.contactPhone}</p>}<p>{record.address}</p></section>
    <section className={styles.card}><h3>Assigned professional</h3><p>{record.contractorName||'Not assigned'}</p><p>{record.contractorEmail}</p>{record.contractorId&&<a href={'/time-clock?contractor='+encodeURIComponent(record.contractorId)}>View work hours →</a>}</section>
    <section className={styles.card}><h3>Internal records</h3><a className={styles.activity} href={href('notes')}>Notes <span>{record.notes?.length??0}</span></a><a className={styles.activity} href={href('calls')}>Call logs <span>{record.callLogs?.length??0}</span></a></section>
  </aside></div>;
}
