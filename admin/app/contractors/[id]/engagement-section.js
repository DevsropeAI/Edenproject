'use client';

import {useEffect,useState,useCallback} from 'react';
import ui from './showcase.module.css';

export default function EngagementSection({request,kind,refresh}){
  const messages=kind==='messages';
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(null);
  const [error,setError]=useState('');

  const load=useCallback(async()=>{
    setLoading(true);
    setError('');
    try{
      const data=await request(messages?'getMessages':'getReviewSubmissions');
      setItems(messages?data.messages:data.submissions);
    }catch(e){setError(e.message);}
    finally{setLoading(false);}
  },[request,messages]);

  useEffect(()=>{load();},[load]);

  async function update(item,status){
    setBusy(item.id);
    setError('');
    try{
      await request(messages?'markMessageRead':'moderateReview',item.id,
        messages?{}:{status});
      await load();
      if(!messages)await refresh?.();
    }catch(e){setError(e.message);}
    finally{setBusy(null);}
  }

  return <section className={ui.panel}>
    <header className={ui.panelHeader}>
      <div>
        <h2>{messages?'Customer messages':'Customer review submissions'}</h2>
        <p>{messages?'Messages received through this business profile.':'Approve customer reviews before publishing them.'}</p>
      </div>
      <button type="button" className="button-secondary" onClick={load} disabled={loading||!!busy}>Refresh</button>
    </header>
    {error&&<p role="alert" className={ui.error}>{error}</p>}
    {loading&&<p>Loading...</p>}
    {!loading&&!items.length&&!error&&<p>{messages?'No messages yet.':'No customer review submissions yet.'}</p>}
    {!loading&&items.map(item=><article className={ui.review} key={item.id}>
      <h3>{item.name}</h3>
      <small>{messages?(item.isRead?'Read':'New'):item.status.toUpperCase()} · {new Date(item.createdAt).toLocaleString()}</small>
      <p><strong>Email:</strong> <a href={'mailto:'+item.email}>{item.email}</a></p>
      {item.phone&&<p><strong>Phone:</strong> {item.phone}</p>}
      {!messages&&<p style={{color:'#b7791f',fontSize:20}}>{'★'.repeat(item.rating)}{'☆'.repeat(5-item.rating)}</p>}
      {item.completionDate&&<p>Project completed: {item.completionDate}</p>}
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{item.message}</p>
      <div className={ui.actions}>
        {messages?!item.isRead&&<button type="button" className="button-primary" disabled={!!busy} onClick={()=>update(item)}>Mark as read</button>:<>
          {item.status!=='approved'&&<button type="button" className="button-primary" disabled={!!busy} onClick={()=>update(item,'approved')}>Approve</button>}
          {item.status!=='rejected'&&<button type="button" className="button-secondary" disabled={!!busy} onClick={()=>update(item,'rejected')}>Reject</button>}
        </>}
      </div>
    </article>)}
  </section>;
}