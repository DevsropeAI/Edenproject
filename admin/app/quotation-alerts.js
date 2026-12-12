'use client';
import {useEffect,useState} from 'react';
import {loadQuotationNotifications} from './actions';
import {quotationLink} from './quotation-link.mjs';
export default function QuotationAlerts(){
  const [items,setItems]=useState([]),[failed,setFailed]=useState(false);
  useEffect(()=>{let disposed=false,busy=false;
    async function refresh(){if(busy)return;busy=true;try{const result=await loadQuotationNotifications();if(!disposed){setFailed(!result.ok);if(result.ok)setItems(result.data);}}catch{if(!disposed)setFailed(true);}finally{busy=false;}}
    refresh();const timer=setInterval(refresh,15000);return()=>{disposed=true;clearInterval(timer);};
  },[]);
  if(failed)return <p role="status">Quotation notifications unavailable. Retrying…</p>;
  if(!items.length)return null;
  return <section className="live-journey-alerts" aria-label="Customer quotation decisions" aria-live="polite"><h2>Customer quotation decisions</h2><div>{items.map(item=><article key={item.bookingId}><strong>Request #{item.bookingId} · Quotation {item.status}</strong><p>{item.status==='approved'?'Customer approved the quotation. Assignment remains controlled by admin.':'Customer rejected the quotation. Admin can assign the lead and manage the quotation separately.'}</p><a href={quotationLink(item)}>View request</a></article>)}</div></section>;
}
