'use client';
import {useEffect,useState} from 'react';
import {loadLiveJourneys} from './actions';
export default function LiveJourneyAlerts(){
  const [journeys,setJourneys]=useState([]),[error,setError]=useState('');
  useEffect(()=>{
    let disposed=false,busy=false;
    async function refresh(){if(busy)return;busy=true;
      try{const result=await loadLiveJourneys();if(!disposed){if(result.ok){setJourneys(result.data.journeys);setError('');}else{setError(result.message);setJourneys([]);}}}
      catch{if(!disposed){setError('Live journey alerts unavailable. Retrying…');setJourneys([]);}}
      finally{busy=false;}
    }
    refresh();const timer=setInterval(refresh,15000);return()=>{disposed=true;clearInterval(timer);};
  },[]);
  if(error)return <p className="live-journey-notice" role="status">{error}</p>;
  if(!journeys.length)return null;
  return <section className="live-journey-alerts" aria-label="Live contractor journeys" aria-live="polite">
    <h2><span className="live-dot"/>{journeys.length} contractor{journeys.length===1?'':'s'} sharing live location</h2>
    <p>Updates every 15 seconds. Positions move when fresh GPS coordinates arrive; this does not reload Google Maps.</p>
    <div>{journeys.map(job=><article key={job.id}><strong>{job.contractorName}</strong><p>Sharing with {job.customerName} · Booking #{job.id}</p><p>Destination: {job.destination}</p><a href={`/?section=Map&search=${encodeURIComponent(job.contractorName)}`}>Follow on map →</a></article>)}</div>
  </section>;
}
