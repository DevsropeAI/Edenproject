'use client';
import {useEffect,useState} from 'react';
import AdminSidebar,{AdminPageHeader} from '../admin-sidebar';
import {backupAction} from './actions';
import ui from './backups.module.css';
const size=bytes=>bytes>=1024*1024?(bytes/1024/1024).toFixed(1)+' MB':Math.ceil(bytes/1024)+' KB';
export default function BackupManager({initial,initialError}){
  const [data,setData]=useState(initial),[error,setError]=useState(initialError),[busy,setBusy]=useState(false);
  async function refresh(){const result=await backupAction();if(result.ok){setData(result.data);setError('');}else setError(result.message);}
  useEffect(()=>{const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},5000);return()=>clearInterval(timer);},[]);
  async function create(mode='sql'){setBusy(true);setError('');try{const r=await backupAction(true,mode);if(!r.ok)setError(r.message);else await refresh();}finally{setBusy(false);}}
  const running=data?.backups?.some(b=>b.status==='creating');
  return <div className="shell"><AdminSidebar><nav><a href="/">Dashboard</a><a href="/operations?view=leads">Leads</a><a href="/operations?view=projects">Projects</a><a href="/time-clock">Time Clock</a><a href="/email">Email</a></nav></AdminSidebar><main className={ui.main}><AdminPageHeader/>
    <section className={ui.panel}><div className={ui.heading}><div><h2>Backups</h2><p>The first full backup includes all files. Later backups include fresh SQL and new or changed files.</p></div>
      <button type="button" disabled={busy||running} onClick={()=>create('incremental')}>{busy||running?'Creating backup…':'Back up SQL and files'}</button>
      <button type="button" disabled={busy||running} onClick={()=>create('sql')}>Create SQL backup</button></div>
      {error&&<p role="alert" className={ui.error}>{error}</p>}
      <div className={ui.note}><strong>Database: {data?.database||'—'}</strong>
        <p>Keep the first archive and every following part on your computer or separate storage. Each part contains a restore inventory. All parts listed for a backup are needed to restore it.</p>
        <p>Full backups temporarily pause saves and uploads while capturing files and SQL. Archives contain private records and configuration, so store them privately. YouTube and Google Drive videos remain in their external accounts.</p>
      </div>
      <div className={ui.table}><table><thead><tr><th>Created (Asia/Karachi)</th><th>Reason</th><th>Status</th><th>Size</th><th>Download</th></tr></thead><tbody>{data?.backups?.map(b=><tr key={b.id}><td>{new Date(b.createdAt).toLocaleString('en-GB',{timeZone:'Asia/Karachi'})}<small>{b.id.slice(0,8)}</small></td><td>{b.mode==='incremental'?'SQL and files':b.reason==='manual'?'SQL backup':'Before migration'}</td><td><span className={ui.status} data-state={b.status}>{b.status}</span>{b.status==='creating'&&b.progress&&<small>{b.progress}</small>}{b.error&&<small className={ui.error}>{b.error}</small>}</td><td>{b.archiveBytes?size(b.archiveBytes):b.bytes?size(b.bytes):'—'}{b.mode==='incremental'&&b.status==='completed'&&<small>{b.newFiles} new or changed files · {b.totalFiles} files in restore</small>}</td><td>{b.status==='completed'?<a href={'/backups/'+b.id+'/download'}>Download {b.mode==='incremental'?'.tar.gz':'.sql'}</a>:'—'}{b.parts?.length>1&&<details><summary>Earlier parts needed ({b.parts.length-1})</summary>{b.parts.slice(0,-1).map((id,index)=><p key={id}><a href={'/backups/'+id+'/download'}>Part {index+1} · {id.slice(0,8)}</a></p>)}</details>}</td></tr>)}</tbody></table>{!data?.backups?.length&&<p className={ui.empty}>No backups yet. Create your first SQL backup before updating.</p>}</div>
      <button type="button" className={ui.refresh} onClick={refresh}>Refresh</button>
    </section><section className={ui.panel}><h3>Automatic migrations on restart</h3><p>The backend checks reviewed migrations when PM2 starts it. It saves a SQL backup before applying pending changes and skips versions already applied. If backup creation or migration validation fails, startup stops for review.</p><p>Download your backup before updating. To verify recovery, restore it into a separate test database; downloading a file alone does not verify a restore.</p></section>
  </main></div>;
}
