'use client';
import {useEffect,useState} from 'react';
import {loadContractorActivity} from './actions';

export default function ContractorActivity({record}){
  const [open,setOpen]=useState(false),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!open)return;
    let disposed=false,loading=false;
    async function refresh(){
      if(loading)return;loading=true;setBusy(true);
      try{const result=await loadContractorActivity(record.id);if(!disposed){if(result.ok){setData(result.data);setError('');}else setError(result.message);}}
      catch{if(!disposed)setError('Could not load contractor activity. Please retry.');}
      finally{loading=false;if(!disposed)setBusy(false);}
    }
    refresh();const timer=setInterval(refresh,15000);
    return()=>{disposed=true;clearInterval(timer);};
  },[open,record.id]);
  return <div className="contractor-activity"><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide activity':'View jobs & live sharing'}</button>
    {open&&<section aria-label={`Activity for ${record.title}`}>
      <h4>Jobs & live sharing</h4><p>Completed jobs, current assignments and previous assignments. Updates every 15 seconds while open.</p>
      {busy&&!data&&<p role="status">Loading activity…</p>}{error&&<p role="alert">{error}</p>}
      {data&&<><p><strong>{data.completedCount}</strong> completed jobs · <a href={`/?section=Map&search=${encodeURIComponent(record.title)}`}>View contractor on map</a></p>
        {!data.jobs.length&&<p>No assigned or previously accepted jobs yet.</p>}
        <div className="contractor-activity__jobs">{data.jobs.map(job=><article key={job.id}>
          <h4>{job.service} · #{job.id}</h4><p>{job.relationship} · {job.status}</p>
          <dl><dt>Customer</dt><dd>{job.customerName}</dd><dt>Destination</dt><dd>{job.address}</dd><dt>Service date</dt><dd>{job.date?.slice(0,10)||'Not provided'}</dd></dl>
          {job.tracking?<div role="status"><strong>{job.tracking.live?'Live location shared':'Location update paused'}</strong><p>Shared with {job.customerName} for booking #{job.id}. Destination: {job.address}</p><p>Last update: {new Date(job.tracking.sharedAt).toLocaleString()}</p><p>Position: {job.tracking.latitude.toFixed(5)}, {job.tracking.longitude.toFixed(5)}</p></div>:<p>Not currently sharing location for this booking.</p>}
          {job.previousAssignments.length>0&&<p>Previous assignment ended: {job.previousAssignments.map(entry=>[entry.status,entry.at?new Date(entry.at).toLocaleString():null].filter(Boolean).join(' · ')).join('; ')}</p>}
          <a href={`/?section=Orders&search=${encodeURIComponent('Booking #'+job.id)}`}>Open in Orders</a>
        </article>)}</div>
      </>}
    </section>}
  </div>;
}
