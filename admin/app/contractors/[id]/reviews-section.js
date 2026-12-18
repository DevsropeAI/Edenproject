'use client';

import {useState} from 'react';
import ui from './showcase.module.css';

export default function ReviewsSection({reviews,request,run,refresh,busy,error,message,setError,setMessage}){
  const [draft,setDraft]=useState(null);

  function edit(review){
    setError('');
    setMessage('');
    setDraft(review?{...review}:{
      id:crypto.randomUUID(),reviewerName:'',message:'',rating:null,businessReply:'',published:false
    });
  }

  function update(name,value){
    setDraft(previous=>({...previous,[name]:value}));
  }

  function save(event){
    event.preventDefault();
    return run(async()=>{
      const {id,...values}=draft;
      await request('saveReview',id,values);
      await refresh();
      setDraft(null);
      setMessage(values.published?'Review saved for the public profile.':'Review draft saved.');
    });
  }

  function remove(review){
    if(!window.confirm('Delete the review by '+review.reviewerName+'?'))return;
    return run(async()=>{
      await request('deleteReview',review.id);
      await refresh();
      if(draft?.id===review.id)setDraft(null);
      setMessage('Review deleted.');
    });
  }

  return <section className={ui.panel} aria-labelledby="contractor-reviews-title">
    <header className={ui.panelHeader}>
      <div><h2 id="contractor-reviews-title">Reviews</h2><p>Add feedback a customer has shared with you.</p></div>
      {!draft&&<button type="button" className="button-primary" disabled={busy} onClick={()=>edit()}>Add review</button>}
    </header>
    {draft&&<form onSubmit={save}>
      <fieldset className={ui.form} disabled={busy}>
        <label>Reviewer name<input value={draft.reviewerName} maxLength={120} required
          onChange={event=>update('reviewerName',event.target.value)}/></label>
        <label>Rating (optional)
          <select value={draft.rating??''} onChange={event=>update('rating',event.target.value?Number(event.target.value):null)}>
            <option value="">No rating</option>
            {[5,4,3,2,1].map(stars=><option key={stars} value={stars}>{stars} {stars===1?'star':'stars'}</option>)}
          </select>
        </label>
        <label className={ui.full}>Review message<textarea rows={4} value={draft.message} maxLength={3000} required
          onChange={event=>update('message',event.target.value)}/></label>
        <label className={ui.full}>Business reply (optional)<textarea rows={3} value={draft.businessReply} maxLength={3000}
          onChange={event=>update('businessReply',event.target.value)}/></label>
        <div className={ui.full+' '+ui.checks+' '+ui.reviewVisibility}>
          <label><input type="checkbox" checked={Boolean(draft.published)}
            onChange={event=>update('published',event.target.checked)}/>Show on the published profile</label>
        </div>
      </fieldset>
      {error&&<p role="alert" className={ui.error}>{error}</p>}
      <div className={ui.actions}>
        <button type="button" className="button-secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button>
        <button type="submit" className="button-primary" disabled={busy}>{busy?'Saving…':'Save review'}</button>
      </div>
    </form>}
    {!draft&&error&&<p role="alert" className={ui.error}>{error}</p>}
    {message&&<p role="status" className={ui.message}>{message}</p>}
    {!reviews.length&&!draft&&<p>No reviews yet.</p>}
    {reviews.map(review=><article className={ui.review} key={review.id}>
      <h3>{review.reviewerName}</h3>
      <small>{review.published?'Public when profile is published':'Draft'}{review.rating?' · '+review.rating+'/5':''}</small>
      <p>{review.message}</p>
      {review.businessReply&&<p><strong>Business reply</strong><br/>{review.businessReply}</p>}
      <div className={ui.actions}>
        <button type="button" className="button-secondary" disabled={busy||Boolean(draft)} onClick={()=>edit(review)}>Edit</button>
        <button type="button" className="button-secondary" disabled={busy||Boolean(draft)} onClick={()=>remove(review)}>Delete</button>
      </div>
    </article>)}
  </section>;
}
