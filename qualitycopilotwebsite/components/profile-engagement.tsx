'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import styles from './profile-engagement.module.css';
import {QcReviewSignin} from './qc-review-signin';

type Props={
  slug:string;
  businessName:string;
  kind:'messages'|'reviews';
  className?:string;
  autoOpen?:boolean;
};

export function ProfileEngagement({slug,businessName,kind,className,autoOpen=false}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [rating,setRating]=useState(0);
  const [busy,setBusy]=useState(false);
  const [success,setSuccess]=useState(false);
  const [error,setError]=useState('');
  const review=kind==='reviews';
  const [reviewCustomer,setReviewCustomer]=useState('');
  const [checkingSession,setCheckingSession]=useState(false);

  useEffect(()=>{
    if(!autoOpen || review)return;
    const element=dialog.current;
    if(element && !element.open)element.showModal();
  },[autoOpen,review]);

  function open(){
    setRating(0);
    setError('');
    setSuccess(false);
    dialog.current?.showModal();

    if(review){
      setCheckingSession(true);
      setReviewCustomer('');

      fetch('/api/review-session',{cache:'no-store'})
        .then(response=>response.json())
        .then(data=>{
          if(data.authenticated){
            setReviewCustomer(data.name||'Customer');
          }
        })
        .catch(()=>{})
        .finally(()=>setCheckingSession(false));
    }
  }

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    if(review&&!rating){setError('Please select a star rating.');return;}
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try{
      const response=await fetch(`/${slug}/engagement/${kind}`,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...values,...(review?{rating}:{})})
      });
      const data=await response.json();
      if(response.status===401&&review){
        setReviewCustomer('');
      }

      if(!response.ok)throw Error(data.message||'Could not submit.');
      setSuccess(true);
    }catch(e){setError(e instanceof Error?e.message:'Please try again.');}
    finally{setBusy(false);}
  }

  return <>
    <button type="button" className={className||styles.trigger} onClick={open}>
      {!review&&<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" style={{marginRight:8,verticalAlign:'middle'}}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg>}
      {review?'Write a Review':'Send Message'}
    </button>
    <dialog ref={dialog} className={styles.dialog} onCancel={event=>{if(busy)event.preventDefault();}}>
      <div className={styles.content}>
        <button type="button" className={styles.close} aria-label="Close" disabled={busy} onClick={()=>dialog.current?.close()}>×</button>
        <h2>{review?'Review':'Contact'} {businessName}</h2>
        {success?<div role="status" className={styles.success}>
          <h3>{review?'Thank you for your review!':'Message sent!'}</h3>
          <p>{review?'Your review will appear after approval.':'Your message has been received.'}</p>
          <button type="button" className={styles.submit} onClick={()=>dialog.current?.close()}>Done</button>
        </div>:review&&checkingSession
          ?<p role="status">Checking your account...</p>
          :review&&!reviewCustomer
            ?<QcReviewSignin onSignedIn={name=>{
                setReviewCustomer(name);
                setError('');
              }}/>
            :<form onSubmit={submit}>
          {review&&<fieldset className={styles.rating}>
            <legend>Overall rating</legend>
            <div className={styles.stars}>
              {[1,2,3,4,5].map(value=><button key={value} type="button" aria-label={`${value} stars`} aria-pressed={rating===value} onClick={()=>setRating(value)} className={value<=rating?styles.selected:''}>★</button>)}
            </div>
          </fieldset>}
          {review
            ?<p>Reviewing as <strong>{reviewCustomer}</strong></p>
            :<>
              <label>Your name<input name="name" autoComplete="name" required maxLength={120} placeholder="Full name"/></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="Email address"/></label>
            </>}
          {review?<small>Your email will not appear on your public review.</small>:<label>Phone number (optional)<input name="phone" type="tel" autoComplete="tel" maxLength={35}/></label>}
          {review&&<label>Project completion date (optional)<input type="date" name="completionDate" max={new Date().toISOString().slice(0,10)}/></label>}
          <label>{review?'Your review':'Your message'}<textarea name="message" required rows={5} maxLength={review?3000:5000} placeholder={review?'Describe your experience...':'Tell us about your project...'}/></label>
          {error&&<p className={styles.error} role="alert">{error}</p>}
          <button type="submit" className={styles.submit} disabled={busy}>{busy?'Submitting...':review?'Submit Review':'Send Message'}</button>
        </form>}
      </div>
    </dialog>
  </>;
}

export function ProfileRating({rating,count}:{rating:number;count:number}){
  return <a href="#reviews" className={styles.ratingSummary}>
    <span className={styles.summaryStars} aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      <span>★★★★★</span>
      <span className={styles.filledStars} style={{width:`${Math.min(100,Math.max(0,rating/5*100))}%`}}>★★★★★</span>
    </span>
    {count>0&&<strong>{rating.toFixed(1)}</strong>}
    <span>({count} {count===1?'review':'reviews'})</span>
  </a>;
}