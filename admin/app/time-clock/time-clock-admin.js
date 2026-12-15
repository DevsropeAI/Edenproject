'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import AdminSidebar,{AdminPageHeader} from '../admin-sidebar';
import {approveTimeEntry} from './actions';
import ui from './time-clock.module.css';
const duration=ms=>{const s=Math.floor(ms/1000);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');};
const date=(stamp,zone)=>stamp?new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(stamp)):'—';
export default function TimeClockAdmin({data,error,filters}){
  const router=useRouter(),received=useRef(Date.now());
  const [now,setNow]=useState(Date.now()),[busy,setBusy]=useState(null),[message,setMessage]=useState(''),[zone,setZone]=useState('UTC');
  useEffect(()=>{const stamp=Date.now();received.current=stamp;setNow(stamp);},[data]);
  useEffect(()=>{setZone(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');},[]);
  useEffect(()=>{const tick=setInterval(()=>setNow(Date.now()),1000),refresh=setInterval(()=>router.refresh(),30000);return()=>{clearInterval(tick);clearInterval(refresh);};},[router]);
  const entries=data?.entries??[];
  const elapsed=e=>e.elapsedMs+(e.status==='running'?Math.max(0,now-received.current):0);
  const groups=[...new Set(entries.map(e=>e.contractorId))].map(id=>{const items=entries.filter(e=>e.contractorId===id);return {id,name:items[0].contractorName||'Subcontractor',email:items[0].contractorEmail,items,total:items.reduce((n,e)=>n+elapsed(e),0)};});
  async function approve(id){setBusy(id);setMessage('');try{const r=await approveTimeEntry(id);if(!r.ok)setMessage(r.message);else router.refresh();}catch{setMessage('Could not approve this entry. Please retry.');}finally{setBusy(null);}}
  return <div className="shell"><AdminSidebar><nav><a href="/">Dashboard</a><a href="/operations?view=leads">Leads</a><a href="/operations?view=projects">Projects</a><a href="/operations?view=tasks">Tasks</a><a href="/operations?view=schedule">Schedule</a><a href="/time-clock" aria-current="page">Time Clock</a><a href="/email">Email</a></nav></AdminSidebar><main className={ui.main}><AdminPageHeader/>
    <div className={ui.heading}><div><h1>Time Clock</h1><p>Recorded work by subcontractor, project and subject. Timers use server timestamps.</p></div><button className="button-secondary" onClick={()=>router.refresh()}>Refresh</button></div>
    {error?<section className={ui.panel}><p role="alert">{error}</p><p>Deploy the backend and apply migration 013 to enable time tracking.</p></section>:<>
      <div className={ui.metrics}>{[['Working now',entries.filter(e=>e.status==='running').length],['Paused',entries.filter(e=>e.status==='paused').length],['Recorded time',duration(entries.reduce((n,e)=>n+elapsed(e),0))],['Awaiting approval',entries.filter(e=>e.status==='submitted').length]].map(([title,value])=><article key={title}><span>{title}</span><strong>{value}</strong></article>)}</div>
      <form className={ui.filters} method="GET"><label>Subcontractor<select name="contractor" defaultValue={filters.contractor??''}><option value="">All subcontractors</option>{(data.contractors??[]).map(c=><option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}</select></label><label>Work date from<input name="from" type="date" defaultValue={filters.from??''}/></label><label>Through<input name="to" type="date" defaultValue={filters.to??''}/></label><button className="button-primary">Apply filters</button><a href="/time-clock">Clear</a></form>
      {message&&<p role="alert">{message}</p>}{data.hasMore&&<p>Showing the latest 1,000 matching entries. Narrow the work-date range for older history.</p>}
      <section className={ui.panel}><h2>Subcontractor overview</h2><div className={ui.people}>{groups.map(g=><article key={g.id}><div><strong>{g.name}</strong><small>{g.email}</small></div><span>{g.items.some(e=>e.status==='running')?'● Working':g.items.some(e=>e.status==='paused')?'Paused':'Not clocked in'}</span><b>{duration(g.total)}</b></article>)}{!groups.length&&<p>No time entries match these filters.</p>}</div></section>
      <section className={ui.panel}><h2>Time entries</h2><div className={ui.scroll}><table><thead><tr>{['Subcontractor / project','Subject / task','Work date','Clock in / out','Elapsed','Status','Created',''].map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{entries.map(e=><tr key={e.id}><td><strong>{e.contractorName}</strong><a href={'/operations?view=projects&id='+e.projectId}>{e.projectTitle}</a></td><td><strong>{e.subject}</strong><small>{e.taskTitle||'Project-level work'}</small></td><td>{e.workDate}<small>{zone}</small></td><td>{date(e.startedAt,zone)}<small>{e.stoppedAt?date(e.stoppedAt,zone):'Still open'}</small></td><td className={ui.elapsed}>{duration(elapsed(e))}</td><td><span className={ui.badge} data-status={e.status}>{e.status}</span></td><td>{date(e.createdAt,zone)}</td><td>{e.status==='submitted'&&<button className="button-secondary" disabled={busy!==null} onClick={()=>approve(e.id)}>{busy===e.id?'Approving…':'Approve'}</button>}{e.status==='approved'&&<small>Approved {date(e.approvedAt,zone)}</small>}</td></tr>)}</tbody></table></div><p className={ui.note}>Clock times are displayed in {zone}. Live counters update locally. Work status refreshes every 30 seconds. Paused time is excluded. Clocking out submits time; it does not complete a task.</p></section>
    </>}
  </main></div>;
}
