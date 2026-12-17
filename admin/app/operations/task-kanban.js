'use client';
import {useState} from 'react';
import {formatAssignedDate} from './task-date';
import styles from './task-kanban.module.css';
const columns=[['scheduled','To do','#6c8caf'],['in_progress','In progress','#cf9b37'],['completed','Completed','#4c9670'],['cancelled','Cancelled','#a3a8b0']];
const date=value=>value?new Date(value).toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}):null;
export default function TaskKanban({entries,busy=false,onMove,onOpen,onAdd}){
  const [over,setOver]=useState(null);
  return <div className={styles.board} aria-label="Task status board">{columns.map(([status,label,color])=>{
    const items=entries.filter(e=>e.task.status===status);
    return <section key={status} className={styles.column} data-over={over===status} style={{'--column-color':color}} onDragOver={e=>{if(!busy){e.preventDefault();setOver(status);}}} onDragLeave={()=>setOver(null)} onDrop={e=>{e.preventDefault();setOver(null);if(busy)return;const id=e.dataTransfer.getData('text/plain');const entry=entries.find(e=>e.task.id===id);if(entry&&entry.task.status!==status)onMove(entry.task,status,entry.record);}}>
      <header><span className={styles.dot}/><h3>{label}</h3><span className={styles.count}>{items.length}</span></header>
      <div className={styles.cards}>{items.map(({task,record})=><article key={task.id} className={styles.task} draggable={!busy} onDragStart={e=>e.dataTransfer.setData('text/plain',task.id)}>
        <small className={styles.project}>{record.title} · #{record.id}</small>
        <button type="button" className={styles.subject} onClick={()=>onOpen(task,record)}>{task.title}</button>
        {task.instructions&&<p className={styles.description}>{task.instructions}</p>}
        <div className={styles.meta}><span style={{fontWeight:700}}>Assigned · {formatAssignedDate(task)}</span>{task.endsAt&&<span>Due · {date(task.endsAt)}</span>}<span>Created · {date(task.createdAt)||'—'}</span></div>
        <footer><span className={styles.avatar}>{(record.contractorName||'S').slice(0,1)}</span><span>{record.contractorName||'Unassigned'}</span></footer>
        <label className={styles.move}>Move to<select aria-label={'Status for '+task.title} value={task.status} disabled={busy} onChange={e=>onMove(task,e.target.value,record)}>{columns.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
      </article>)}{!items.length&&<p className={styles.empty}>No tasks</p>}</div>
      {onAdd&&<button type="button" className={styles.add} disabled={busy} onClick={()=>onAdd(status)}>+ Add task</button>}
    </section>;
  })}</div>;
}
