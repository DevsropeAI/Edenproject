'use client';

import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';

import {approveTeamTime} from './actions';

import styles from '../team.module.css';
import clock from './clock.module.css';

function duration(ms){
  const minutes=Math.floor(Math.max(0,ms)/60000);

  return Math.floor(minutes/60)+'h '+
    String(minutes%60).padStart(2,'0')+'m';
}

function elapsed(entry,serverNow,localOffset){
  return Number(entry.elapsedMs)+
    (
      entry.status==='running'
        ?Math.max(0,localOffset)
        :0
    );
}

function displayTime(value,zone){
  if(!value)return '—';

  try{
    return new Intl.DateTimeFormat('en',{
      timeZone:zone||'UTC',
      month:'short',
      day:'numeric',
      hour:'2-digit',
      minute:'2-digit'
    }).format(new Date(Number(value)));
  }catch{
    return new Date(Number(value)).toLocaleString();
  }
}

export default function TeamTimeClock({data}){
  const router=useRouter();

  const [member,setMember]=useState('');
  const [project,setProject]=useState('');
  const [status,setStatus]=useState('');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [busy,setBusy]=useState(null);
  const [notice,setNotice]=useState('');
  const [offset,setOffset]=useState(0);

  useEffect(()=>{
    const origin=Date.now();

    setOffset(0);

    const ticker=setInterval(
      ()=>setOffset(Date.now()-origin),
      1000
    );

    return ()=>clearInterval(ticker);
  },[data.serverNow]);

  useEffect(()=>{
    const timer=setInterval(()=>{
      if(document.visibilityState==='visible'){
        router.refresh();
      }
    },30000);

    return ()=>clearInterval(timer);
  },[router]);

  const projects=[
    ...new Map(
      data.entries.map(entry=>[
        entry.projectId,
        entry.projectTitle
      ])
    ).entries()
  ];

  const entries=data.entries.filter(entry=>
    (!member||entry.contractorId===member)&&
    (!project||entry.projectId===project)&&
    (!status||entry.status===status)&&
    (!from||entry.workDate>=from)&&
    (!to||entry.workDate<=to)
  );

  const total=entries.reduce(
    (sum,entry)=>sum+elapsed(entry,data.serverNow,offset),
    0
  );

  async function approve(entry){
    if(busy)return;

    setBusy(entry.id);
    setNotice('');

    try{
      const result=await approveTeamTime(entry.id);

      setNotice(
        result.ok
          ?'Time entry approved.'
          :result.message
      );

      if(result.ok)router.refresh();
    }catch{
      setNotice('Could not approve the time entry.');
    }finally{
      setBusy(null);
    }
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            QUALITY COPILOT / TEAM WORKSPACE
          </span>

          <h1>Team Time Clock</h1>

          <p>
            Monitor office staff working hours,
            open timers and submitted time.
          </p>
        </div>

        <a href="/team" className={styles.secondary}>
          Back to Team Members
        </a>
      </header>

      <div className={styles.metrics}>
        {[
          ['Clocked in',entries.filter(e=>e.status==='running').length],
          ['Paused',entries.filter(e=>e.status==='paused').length],
          ['Awaiting approval',entries.filter(e=>e.status==='submitted').length],
          ['Approved',entries.filter(e=>e.status==='approved').length],
          ['Tracked hours',duration(total)]
        ].map(([label,value])=>(
          <div key={label} className={styles.metric}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <section className={styles.panel}>
        <div className={clock.filters}>
          <label>
            Team member
            <select
              value={member}
              onChange={e=>setMember(e.target.value)}
            >
              <option value="">All members</option>
              {data.contractors.map(person=>(
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Project
            <select
              value={project}
              onChange={e=>setProject(e.target.value)}
            >
              <option value="">All projects</option>
              {projects.map(([id,title])=>(
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>

          <label>
            Status
            <select
              value={status}
              onChange={e=>setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="running">Running</option>
              <option value="paused">Paused</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
            </select>
          </label>

          <label>
            From
            <input
              type="date"
              value={from}
              onChange={e=>setFrom(e.target.value)}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={to}
              onChange={e=>setTo(e.target.value)}
            />
          </label>
        </div>
      </section>

      {notice&&(
        <div className={styles.notice} role="status">
          {notice}
        </div>
      )}

      <section className={styles.panel}>
        <h2>Time entries</h2>

        {data.hasMore&&(
          <p role="alert">
            Showing the most recent 1,000 entries.
            Totals and filters apply to these displayed entries.
          </p>
        )}

        <div className={clock.entries}>
          {entries.map(entry=>(
            <article key={entry.id} className={clock.entry}>
              <div>
                <small>TEAM MEMBER</small>
                <strong>{entry.contractorName||'Team member'}</strong>
                <span>{entry.projectTitle}</span>
              </div>

              <div>
                <small>WORK</small>
                <strong>{entry.subject}</strong>
                <span>{entry.taskTitle||'Project-level work'}</span>
              </div>

              <div>
                <small>WORK DATE</small>
                <strong>{entry.workDate}</strong>
                <span>{entry.timeZone}</span>
              </div>

              <div>
                <small>CLOCK IN / OUT</small>
                <strong>
                  {displayTime(entry.startedAt,entry.timeZone)}
                </strong>
                <span>
                  {entry.stoppedAt
                    ?displayTime(entry.stoppedAt,entry.timeZone)
                    :'Still open'}
                </span>
              </div>

              <div>
                <small>ELAPSED</small>
                <strong className={clock.duration}>
                  {duration(
                    elapsed(entry,data.serverNow,offset)
                  )}
                </strong>
              </div>

              <div>
                <span
                  className={clock.badge}
                  data-status={entry.status}
                >
                  {entry.status}
                </span>

                {entry.status==='submitted'&&(
                  <button
                    className={styles.secondary}
                    disabled={busy!==null}
                    onClick={()=>approve(entry)}
                  >
                    {busy===entry.id?'Approving...':'Approve'}
                  </button>
                )}
              </div>
            </article>
          ))}

          {!entries.length&&(
            <div className={styles.empty}>
              No matching time entries.
            </div>
          )}
        </div>

        <p className={styles.muted}>
          Automatically refreshes every 30 seconds.
          Paused time is excluded.
          Clocking out submits time without completing a task.
        </p>
      </section>
    </main>
  );
}