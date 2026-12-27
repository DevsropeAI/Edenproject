'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveOperation} from '../operations-actions';
import TaskKanban from './task-kanban';
import {assignedDate,formatAssignedDate} from './task-date';
import ProjectWorkspace from './project-workspace';

import AdminSidebar,{AdminPageHeader} from '../admin-sidebar';
import styles from './workspace.module.css';

const views={leads:'Leads',projects:'Projects',tasks:'Tasks',schedule:'Schedule'};
const statusLabels={scheduled:'Scheduled',in_progress:'In progress',completed:'Completed',cancelled:'Cancelled'};
const closed=record=>['completed','cancelled','lost'].includes((record.workflowStatus??'').toLowerCase());
function date(value,zone='UTC'){if(!value)return 'Not scheduled';return new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));}

export default function OperationsWorkspace({records,contractors,services,view,selectedId,selectedTab}){
  const router=useRouter(),versions=useRef({});
  const [boardBusy,setBoardBusy]=useState(false),[boardError,setBoardError]=useState('');
  async function moveTask(task,status,record){setBoardBusy(true);setBoardError('');try{const r=await saveOperation(record.id,{...task,action:'saveTask',taskId:task.id,status,version:Math.max(versions.current[record.id]??0,record.version)});if(r.ok){versions.current[record.id]=r.version;router.refresh();}else setBoardError(r.message);}catch{setBoardError('Could not update task. Please retry.');}finally{setBoardBusy(false);}}
  const [search,setSearch]=useState('');
  const [layout,setLayout]=useState('list');
  const [filter,setFilter]=useState('all');
  const [page,setPage]=useState(1),[pageSize,setPageSize]=useState(10);
  const selected=records.find(r=>r.id===selectedId);
  const taskView=['tasks','schedule'].includes(view);
  const activeTab=['overview','tasks','board','schedule','estimates','notes','calls'].includes(selectedTab)?selectedTab:taskView?(view==='tasks'?'tasks':'schedule'):'overview';
  const matches=r=>[r.title,r.customerName,r.contractorName,r.address,'#'+r.id].filter(Boolean).join(' ').toLowerCase().includes(search.toLowerCase());
  const visible=records.filter(r=>matches(r)&&(view==='leads'?r.stage==='lead':r.stage==='project')&&(filter==='all'||(filter==='unassigned'?!r.contractorId:filter==='assigned'?!!r.contractorId:closed(r))));
  const tasks=records.flatMap(record=>(record.tasks??[]).map(task=>({record,task}))).filter(({record,task})=>(matches(record)||task.title.toLowerCase().includes(search.toLowerCase()))&&(filter==='all'||task.status===filter)).sort((a,b)=>(assignedDate(a.task)||'9999-99-99').localeCompare(assignedDate(b.task)||'9999-99-99'));
  const results=taskView?tasks:visible;
  const pages=Math.max(1,Math.ceil(results.length/pageSize)),currentPage=Math.min(page,pages);
  const displayed=results.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const filters=taskView?{all:'All tasks',...statusLabels}:{all:'All',assigned:'Assigned',unassigned:'Unassigned',closed:'Completed / cancelled'};
  return <div className="shell">
    <AdminSidebar>{selected?<nav aria-label="Project navigation"><a href={'/operations?view='+view}>← All {views[view].toLowerCase()}</a>{Object.entries({overview:'Overview',tasks:'Tasks',board:'Task board',schedule:'Schedule',estimates:'Estimates',notes:'Notes',calls:'Call logs'}).map(([key,label])=><a key={key} href={'/operations?'+new URLSearchParams({view,id:selected.id,tab:key})} aria-current={activeTab===key?'page':undefined}>{label}</a>)}<a href={'/?'+new URLSearchParams({section:selected.contractorId?'Orders':'ServiceRequests',search:'#'+selected.id})}>Request & quotation ↗</a></nav>:<nav aria-label="Operations"><a href="/">Dashboard</a><a href="/?section=ServiceRequests">Customer requests</a>
      {Object.entries(views).map(([key,label])=><a key={key} href={'/operations?view='+key} aria-current={view===key?'page':undefined}>{label}</a>)}
      <a href="/time-clock">Time Clock</a><a href="/email">Email</a><a href="/?section=Quotations">Quotations</a><a href="/?section=Contractors">Subcontractors</a><a href="/?section=Orders">Orders</a>
    </nav>}</AdminSidebar>
    <main className={styles.main}>
      <AdminPageHeader/>{selected?<ProjectWorkspace key={selected.id} record={selected} contractors={contractors} services={services} view={view} tab={activeTab}/>:<>
      <div className={styles.metrics}>
        {[['Unassigned leads',records.filter(r=>r.stage==='lead'&&!r.contractorId&&!closed(r)).length],['Assigned leads',records.filter(r=>r.stage==='lead'&&r.contractorId&&!closed(r)).length],['Projects',records.filter(r=>r.stage==='project').length],['Open tasks',records.flatMap(r=>r.tasks??[]).filter(t=>!['completed','cancelled'].includes(t.status)).length]].map(([label,count],i)=><article key={label}><span className={styles.metricIcon}>{['↗','◎','▤','✓'][i]}</span><div><span>{label}</span><strong>{count}</strong></div></article>)}
      </div>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><h2>{views[view]}</h2><p>{view==='leads'?'Manage customer requests, subcontractor assignments and project conversions.':view==='projects'?'Track assigned projects and organize the work ahead.':'Review scheduled work, instructions and task progress.'}</p></div><a className="button-primary" href="/?section=ServiceRequests">View customer requests</a></div>
        <div className={styles.viewTabs}>{Object.entries(views).map(([key,label])=><a key={key} href={'/operations?view='+key} aria-current={view===key?'page':undefined}>{label}</a>)}</div>
        <div className={styles.toolbar}><label>Search {views[view].toLowerCase()}<div className={styles.search}><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" placeholder="Search customer, subcontractor, address or #ID…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></div></label><div className={styles.resultCount}>{results.length} {taskView?'tasks':view} found<label>Show<select aria-label="Rows per page" value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);}}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</select></label></div></div>
        <div className={styles.filterBar} aria-label="Status filters">{Object.entries(filters).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setPage(1);}}>{label}</button>)}</div>
        <div className={styles.taskTabs}><button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}>List</button>{<button type="button" aria-pressed={layout==='board'} onClick={()=>setLayout('board')}>Status board</button>}</div>{boardError&&<p role="alert">{boardError}</p>}{layout==='board'&&taskView?<TaskKanban entries={tasks} busy={boardBusy} onMove={moveTask} onOpen={(task,record)=>router.push('/operations?'+new URLSearchParams({view,id:record.id,tab:'tasks'}))}/>:layout==='board'&&!taskView?<div className={styles.pipeline}>{[...new Set(visible.map(r=>r.workflowStatus||(r.stage==='project'?'Open':'New')))].map(status=><section key={status}><h3>{status} <small>{visible.filter(r=>(r.workflowStatus||(r.stage==='project'?'Open':'New'))===status).length}</small></h3>{visible.filter(r=>(r.workflowStatus||(r.stage==='project'?'Open':'New'))===status).map(r=><a key={r.id} href={'/operations?'+new URLSearchParams({view,id:r.id})} style={{borderLeftColor:r.statusColor||'#d6b34b'}}><strong>{r.title}</strong><span>{r.customerName}</span><small>{r.address}</small></a>)}</section>)}</div>:<div className={styles.tableScroll}><table className={styles.table}>
          <thead><tr>{(taskView?['Task','Project','Subcontractor','Schedule','Status','']:['Request / project','Customer','Address','Subcontractor',view==='projects'?'Tasks':'Quotation','Status','']).map((label,i)=><th scope="col" key={i}>{label||<span className={styles.srOnly}>Actions</span>}</th>)}</tr></thead>
          <tbody>{!displayed.length&&<tr><td colSpan={taskView?6:7} className={styles.empty}><strong>No matching {taskView?'tasks':view}</strong><span>{taskView?'Open a project to schedule its first task.':'Try another search or status filter.'}</span></td></tr>}
            {taskView?displayed.map(({record,task})=><tr key={task.id}><td><strong>{task.title}</strong><span className={styles.secondary}>{task.instructions||'No additional instructions'}</span></td><td>{record.title}<span className={styles.secondary}>#{record.id}</span></td><td>{record.contractorName||'Not assigned'}</td><td><strong>{formatAssignedDate(task)}</strong><span className={styles.secondary}>Created: {date(task.createdAt,task.timeZone)}</span>{task.endsAt&&<span className={styles.secondary}>Legacy deadline: {date(task.endsAt,task.timeZone)}</span>}</td><td><span className={styles.badge} data-status={task.status}>{statusLabels[task.status]}</span></td><td><a className={styles.rowAction} href={'/operations?view='+view+'&id='+record.id}>Manage <span aria-hidden="true">↗</span></a></td></tr>):displayed.map(record=><tr key={record.id}>
              <td><a className={styles.titleLink} href={'/operations?view='+view+'&id='+record.id}>{record.title}</a><span className={styles.secondary}>#{record.id} · {record.stage==='project'?'Project':'Customer request'}</span></td><td>{record.customerName}</td><td><span className={styles.address}>{record.address||'Not provided'}</span></td><td>{record.contractorName?<span className={styles.person}><span>{record.contractorName.slice(0,1)}</span>{record.contractorName}</span>:<span className={styles.secondary}>Not assigned</span>}</td><td>{record.stage==='project'?record.tasks.length+' tasks':<span className={styles.quotation}>{record.quotationStatus||'Not issued'}</span>}</td><td><span className={styles.badge} data-status={closed(record)?'cancelled':record.contractorId?'assigned':'unassigned'}>{record.workflowStatus||(record.stage==='project'?'Open':'New')}</span></td><td><a className={styles.rowAction} href={'/operations?view='+view+'&id='+record.id}>Open <span aria-hidden="true">↗</span></a></td>
            </tr>)}
          </tbody>
        </table></div>}
        <div className={styles.pagination}><span>{results.length?`${(currentPage-1)*pageSize+1}–${Math.min(currentPage*pageSize,results.length)} of ${results.length}`:'0 results'}</span><div><button type="button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>← Previous</button><span>{currentPage} / {pages}</span><button type="button" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>Next →</button></div></div>
      </section>
      </>}
    </main>
  </div>;
}
