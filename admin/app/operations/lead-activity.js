'use client';
import {useRef,useState} from 'react';
import styles from './project-workspace.module.css';

export default function LeadActivity({record,kind,busy,onSave}){
  const form=useRef(null),[error,setError]=useState('');
  const calls=kind==='calls',entries=calls?record.callLogs??[]:record.notes??[];
  async function submit(event){
    event.preventDefault();setError('');
    const data=Object.fromEntries(new FormData(event.currentTarget));
    if(calls){const time=new Date(data.calledAt);if(!Number.isFinite(time.getTime())){setError('Choose a valid call time.');return;}data.calledAt=time.toISOString();data.durationMinutes=Number(data.durationMinutes);}
    const result=await onSave({...data,action:calls?'addCallLog':'addNote'});
    if(result.ok)form.current.reset();else setError(result.message);
  }
  return <section className={styles.card}><h3>{calls?'Call logs':'Notes'}</h3><p>Internal admin history. Not shared with customers or subcontractors.</p>
    <form ref={form} className={styles.smallForm} onSubmit={submit}><fieldset disabled={busy} style={{border:0,padding:0,display:'grid',gap:16}}>
      {calls&&<><label>Contact<input name="contact" maxLength={200} placeholder="Name or phone number"/></label><label>Call date and time<input name="calledAt" type="datetime-local" required/></label><label>Direction<select name="direction"><option value="outgoing">Outgoing</option><option value="incoming">Incoming</option></select></label><label>Outcome<select name="outcome"><option value="answered">Answered</option><option value="no_answer">No answer</option><option value="voicemail">Voicemail</option><option value="busy">Busy</option></select></label><label>Duration (minutes)<input type="number" name="durationMinutes" min="0" max="1440" defaultValue="0" required/></label></>}
      <label>{calls?'Call summary':'Note'}<textarea name="content" required maxLength={10000} rows={5}/></label><button className="button-primary">{busy?'Saving…':calls?'Save call log':'Save note'}</button></fieldset>{error&&<p role="alert">{error}</p>}
    </form><h3 style={{marginTop:30}}>History ({entries.length})</h3>{!entries.length&&<p>No {calls?'calls logged':'notes added'} yet.</p>}
    {[...entries].reverse().map(entry=><article key={entry.id} style={{padding:'18px 0',borderTop:'1px solid #e7e5df'}}><strong>{entry.author} · {new Date(entry.createdAt).toLocaleString()}</strong>{calls&&<p>{entry.direction} · {entry.outcome.replaceAll('_',' ')} · {entry.durationMinutes} min · {new Date(entry.calledAt).toLocaleString()} {entry.contact&&'· '+entry.contact}</p>}<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{entry.content}</p></article>)}
  </section>;
}
