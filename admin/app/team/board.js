'use client';

import {useState} from 'react';
import styles from './team.module.css';

export const columns=[
  {id:'scheduled',title:'Pending',color:'slate'},
  {id:'today',title:'Today',color:'blue'},
  {id:'in_progress',title:'In progress',color:'amber'},
  {id:'overdue',title:'Overdue',color:'red'},
  {id:'completed',title:'Done',color:'green'}
];

function projectDate(zone){
  try{
    const parts=new Intl.DateTimeFormat('en-CA',{
      timeZone:zone||'UTC',
      year:'numeric',
      month:'2-digit',
      day:'2-digit'
    }).formatToParts(new Date());

    const get=type=>parts.find(p=>p.type===type)?.value;

    return `${get('year')}-${get('month')}-${get('day')}`;
  }catch{
    return new Date().toISOString().slice(0,10);
  }
}

export function categoryOf(task,project){
  if(task.status==='completed')return 'completed';
  if(task.status==='cancelled')return 'cancelled';

  if(task.category)return task.category;

  const today=projectDate(task.timeZone||project?.timeZone);

  if((task.dueDate||task.workDate)<today)return 'overdue';
  if(task.status==='in_progress')return 'in_progress';
  if(task.workDate<=today)return 'today';

  return 'scheduled';
}

function deadlineInfo(task,project){
  if(task.status==='completed'||task.status==='cancelled'){
    return {overdue:0,today:false};
  }

  if(typeof task.overdueDays==='number'){
    return {
      overdue:task.overdueDays,
      today:!!task.dueToday
    };
  }

  const deadline=task.dueDate||task.workDate;
  const today=projectDate(task.timeZone||project?.timeZone);

  const days=(
    Date.parse(today+'T00:00:00Z')-
    Date.parse(deadline+'T00:00:00Z')
  )/86400000;

  return {
    overdue:Number.isFinite(days)?Math.max(0,Math.round(days)):0,
    today:deadline===today
  };
}

function initials(name){
  return (name||'?').trim().split(/\s+/)
    .slice(0,2)
    .map(word=>word[0]?.toUpperCase()||'')
    .join('');
}

function displayDate(value){
  if(!value)return 'Not assigned';

  const date=new Date(value.slice(0,10)+'T00:00:00Z');

  if(Number.isNaN(date.getTime()))return value;

  return new Intl.DateTimeFormat('en',{
    month:'short',
    day:'numeric',
    year:'numeric',
    timeZone:'UTC'
  }).format(date);
}

export default function TeamBoard({
  data,
  onEdit,
  onReminder,
  busy=false,
  publicView=false
}){
  const [member,setMember]=useState('');
  const [project,setProject]=useState('');
  const [status,setStatus]=useState('');
  const [query,setQuery]=useState('');
  const [view,setView]=useState('board');

  const projects=new Map(
    data.projects.map(p=>[p.id,p])
  );

  const members=new Map(
    data.members.map(m=>[m.id,m])
  );

  const base=data.tasks
    .filter(t=>t.status!=='cancelled')
    .map(t=>({
      ...t,
      boardCategory:categoryOf(
        t,projects.get(t.projectId)
      )
    }));

  const visible=base.filter(t=>{
    const worker=members.get(t.assigneeId);

    return (
      (!member||
        (member==='unassigned'
          ?!t.assigneeId
          :t.assigneeId===member))&&
      (!project||t.projectId===project)&&
      (
        t.title+' '+
        (worker?.name||'Unassigned')+' '+
        (projects.get(t.projectId)?.title||'')
      ).toLowerCase().includes(query.toLowerCase().trim())
    );
  });

  const tasks=visible
    .filter(t=>!status||t.boardCategory===status)
    .sort((a,b)=>
      (a.workDate||'9999').localeCompare(b.workDate||'9999')
    );

  function renderTask(task){
    const person=members.get(task.assigneeId);
    const project=projects.get(task.projectId);

    const column=columns.find(c=>c.id===task.boardCategory);
    const deadline=deadlineInfo(task,project);

    const emailLink=person?.email
      ?'mailto:'+encodeURIComponent(person.email)
        .replace('%40','@')+
        '?subject='+encodeURIComponent(
          'Quality Copilot | '+task.title
        )
      :null;

    return (
      <article
        key={task.id}
        className={styles.taskCard}
        data-tone={column?.color}
      >
        <div className={styles.taskTop}>
          <span>{project?.title||'Project'}</span>
          <span className={styles.stateChip}>
            {deadline.overdue>0
              ?'Overdue by '+deadline.overdue+' '+
                (deadline.overdue===1?'day':'days')
              :column?.title}
          </span>
        </div>

        <h3>{task.title}</h3>

        {!publicView&&task.instructions&&(
          <p className={styles.taskDescription}>
            {task.instructions}
          </p>
        )}

        <div className={styles.dateBox}>
          <small>ASSIGNED DATE</small>
          <strong>{displayDate(task.workDate)}</strong>
        </div>

        <div className={styles.dateBox}>
          <small>
            {deadline.overdue>0?'DEADLINE PASSED':
              deadline.today?'DUE TODAY':'DUE DATE'}
          </small>
          <strong>{displayDate(task.dueDate||task.workDate)}</strong>
        </div>

        <div className={styles.personRow}>
          <div className={styles.avatar}>
            {initials(person?.name||'Unassigned')}
          </div>

          <div className={styles.personInfo}>
            <strong>{person?.name||'Unassigned'}</strong>
            <small>{person?.jobTitle||'Awaiting assignment'}</small>
          </div>

          {emailLink&&(
            <a
              className={styles.iconButton}
              href={emailLink}
              aria-label={'Email '+person.name}
              title={'Email '+person.name}
            >
              <svg width="19" height="19" viewBox="0 0 24 24"
                fill="none" stroke="currentColor"
                strokeWidth="1.7" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2"/>
                <path d="m3 6 9 7 9-7"/>
              </svg>
            </a>
          )}
        </div>

        {task.createdAt&&(
          <small className={styles.muted}>
            Created {displayDate(task.createdAt)}
          </small>
        )}

        {!publicView&&task.mailDelivery&&(
          <div
            className={styles.mailStatus}
            data-delivery={task.mailDelivery.status}
          >
            <strong>
              {({
                pending:'Email queued',
                retry:'Email retry scheduled',
                sent:'Email accepted by mail server',
                failed:'Email delivery failed',
                cancelled:'Email cancelled'
              })[task.mailDelivery.status]||'Email status unavailable'}
            </strong>

            <small>
              {task.mailDelivery.type?.replaceAll('_',' ')}
              {' · '}
              {task.mailDelivery.attempts} attempts

              {task.mailDelivery.sentAt
                ?' · '+displayDate(task.mailDelivery.sentAt)
                :''
              }
            </small>
          </div>
        )}

        {!publicView&&(
          <div className={styles.cardActions}>
            {onEdit&&(
              <button
                type="button"
                onClick={()=>onEdit(task)}
                disabled={busy}
              >
                Edit task
              </button>
            )}

            {onReminder&&person&&
              task.status!=='completed'&&(
              <button
                type="button"
                onClick={()=>onReminder(task)}
                disabled={busy}
              >
                Send reminder
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <section className={styles.board}>
      <div className={styles.metrics}>
        {columns.map(column=>(
          <button
            key={column.id}
            type="button"
            className={styles.metric}
            data-tone={column.color}
            aria-pressed={status===column.id}
            onClick={()=>setStatus(
              status===column.id?'':column.id
            )}
          >
            <span>{column.title}</span>
            <strong>
              {visible.filter(t=>t.boardCategory===column.id).length}
            </strong>
            <small>View tasks</small>
          </button>
        ))}
      </div>

      <div className={styles.filters}>
        <label>
          Search
          <input
            value={query}
            onChange={event=>setQuery(event.target.value)}
            placeholder="Task, person or project..."
          />
        </label>

        <label>
          Team member
          <select
            value={member}
            onChange={event=>setMember(event.target.value)}
          >
            <option value="">All team members</option>
            <option value="unassigned">Unassigned</option>
            {data.members.map(person=>(
              <option key={person.id} value={person.id}>
                {person.name}
                {person.jobTitle?' · '+person.jobTitle:''}
              </option>
            ))}
          </select>
        </label>

        <label>
          Project
          <select
            value={project}
            onChange={event=>setProject(event.target.value)}
          >
            <option value="">All projects</option>
            {data.projects.map(project=>(
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
        </label>

        <label>
          Status
          <select
            value={status}
            onChange={event=>setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {columns.map(column=>(
              <option key={column.id} value={column.id}>
                {column.title}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={styles.secondary}
          onClick={()=>{
            setMember('');
            setProject('');
            setStatus('');
            setQuery('');
          }}
        >
          Reset filters
        </button>
      </div>

      <div className={styles.boardToolbar}>
        <span>{tasks.length} matching tasks</span>

        <div className={styles.segment}>
          <button
            type="button"
            aria-pressed={view==='board'}
            onClick={()=>setView('board')}
          >
            Kanban
          </button>

          <button
            type="button"
            aria-pressed={view==='list'}
            onClick={()=>setView('list')}
          >
            List
          </button>
        </div>
      </div>

      {view==='board'?(
        <div
          className={styles.kanban}
          tabIndex={0}
          aria-label="Scrollable task columns"
        >
          {columns
            .filter(column=>!status||column.id===status)
            .map(column=>{
              const items=tasks.filter(
                t=>t.boardCategory===column.id
              );

              return (
                <section
                  className={styles.column}
                  key={column.id}
                  data-tone={column.color}
                >
                  <header>
                    <span className={styles.dot}/>
                    <strong>{column.title}</strong>
                    <span className={styles.count}>
                      {items.length}
                    </span>
                  </header>

                  <div className={styles.columnBody}>
                    {items.map(renderTask)}

                    {!items.length&&(
                      <div className={styles.empty}>
                        No matching tasks
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
        </div>
      ):(
        <div className={styles.taskList}>
          {tasks.map(renderTask)}

          {!tasks.length&&(
            <div className={styles.empty}>
              No matching tasks
            </div>
          )}
        </div>
      )}
    </section>
  );
}