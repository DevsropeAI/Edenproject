'use client';

import {useCallback,useEffect,useState} from 'react';
import {loadProfileInbox,showcaseAction} from './showcase-actions';
import './profile-inbox.css';

export default function ProfileInbox({kind,contractors=[],initialSearch=''}){
  const messages=kind==='messages';
  const [query,setQuery]=useState(initialSearch);
  const [contractorId,setContractorId]=useState('');
  const [status,setStatus]=useState('');
  const [offset,setOffset]=useState(0);
  const [result,setResult]=useState({items:[],total:0});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [replyDrafts,setReplyDrafts]=useState({});

  const refresh=useCallback(async()=>{
    const response=await loadProfileInbox(kind,{
      search:query,contractorId,status,offset,limit:50
    });

    if(!response.ok){
      setError(response.message);
    }else{
      setResult(response.data);
      setError('');
    }
    setLoading(false);
  },[kind,query,contractorId,status,offset]);

  useEffect(()=>{
    const timer=setTimeout(refresh,250);
    const interval=setInterval(refresh,15000);
    return ()=>{
      clearTimeout(timer);
      clearInterval(interval);
    };
  },[refresh]);

  async function update(item,decision){
    if(busy)return;
    setBusy(item.id);
    setError('');
    setNotice('');

    try{
      const response=await showcaseAction(
        item.contractorId,
        messages?'markMessageRead':'moderateReview',
        item.id,
        messages?{}:{status:decision}
      );

      if(!response.ok)throw Error(response.message);

      setNotice(messages?'Message marked as read.':
        decision==='approved'?'Review approved and published.':'Review rejected.');

      await refresh();
      window.dispatchEvent(new Event('profile-inbox-updated'));
    }catch(error){
      setError(error.message);
    }finally{
      setBusy('');
    }
  }

  async function saveBusinessReply(item){
    if(busy||item.status!=='approved')return;

    const key=item.contractorId+':'+item.id;
    const businessReply=(
      replyDrafts[key]??item.businessReply??''
    ).trim();

    setBusy(item.id);
    setError('');
    setNotice('');

    try{
      const response=await showcaseAction(
        item.contractorId,
        'replyToReview',
        item.id,
        {businessReply}
      );

      if(!response.ok)throw Error(response.message);

      setReplyDrafts(previous=>{
        const next={...previous};
        delete next[key];
        return next;
      });

      setNotice(businessReply
        ?'Business reply saved.'
        :'Business reply removed.');

      await refresh();
    }catch(error){
      setError(error.message);
    }finally{
      setBusy('');
    }
  }

  return <div className="qc-inbox">
    <div className="qc-inbox-intro">
      <div>
        <h3>{messages?'Customer messages':'Customer review submissions'}</h3>
        <p>{messages
          ?'Manage enquiries received across all contractor profiles.'
          :'Approve or reject reviews before they appear publicly.'}</p>
      </div>
      <button type="button" onClick={refresh}>Refresh</button>
    </div>

    <div className="qc-inbox-filters">
      <input type="search" aria-label="Search inbox"
        placeholder="Search contractor, customer or message"
        value={query}
        onChange={e=>{setQuery(e.target.value);setOffset(0);}}/>

      <select aria-label="Filter contractor" value={contractorId}
        onChange={e=>{setContractorId(e.target.value);setOffset(0);}}>
        <option value="">All contractors</option>
        {contractors.map(item=><option key={item.id} value={item.id}>
          {item.title}
        </option>)}
      </select>

      <select aria-label="Filter status" value={status}
        onChange={e=>{setStatus(e.target.value);setOffset(0);}}>
        <option value="">All statuses</option>
        {(messages?['unread','read']:['pending','approved','rejected'])
          .map(value=><option key={value} value={value}>{value}</option>)}
      </select>
    </div>

    {error&&<p role="alert" className="qc-inbox-error">{error}</p>}
    {notice&&<p role="status" className="qc-inbox-notice">{notice}</p>}
    {loading&&<p>Loading inbox...</p>}
    {!loading&&!result.items.length&&!error&&<p>No matching submissions.</p>}

    <p className="qc-inbox-total">{result.total} {messages?'messages':'reviews'}</p>

    {result.items.map(item=>{
      const replyKey=item.contractorId+':'+item.id;
      const replyValue=replyDrafts[replyKey]??item.businessReply??'';
      const currentStatus=messages?(item.isRead?'read':'unread'):item.status;
      return <article key={item.contractorId+':'+item.id}
        id={'record-'+item.id}
        className={'qc-inbox-item qc-inbox-'+currentStatus}>
        <header>
          <div>
            <a className="qc-inbox-contractor"
              href={'/contractors/'+item.contractorId}>{item.contractorName}</a>
            <h3>{item.name}</h3>
          </div>
          <span className={'qc-inbox-status '+currentStatus}>{currentStatus}</span>
        </header>

        <div className="qc-inbox-contact">
          <a href={'mailto:'+item.email}>{item.email}</a>
          {item.phone&&<a href={'tel:'+item.phone}>{item.phone}</a>}
          <time>{new Date(item.createdAt).toLocaleString()}</time>
        </div>

        {!messages&&<div className="qc-inbox-stars">
          {'★'.repeat(Number(item.rating)||0)}
          {'☆'.repeat(5-(Number(item.rating)||0))}
          <span>{item.rating}/5</span>
        </div>}

        <p className="qc-inbox-message">{item.message}</p>
        {item.completionDate&&<p>Project completed: {item.completionDate}</p>}

        {!messages&&item.status==='approved'&&
          <div className="qc-inbox-business-reply">
            <label>
              Business reply
              <textarea
                rows={4}
                maxLength={3000}
                disabled={!!busy}
                value={replyValue}
                placeholder="Write a public response to this review"
                onChange={event=>setReplyDrafts(previous=>({
                  ...previous,
                  [replyKey]:event.target.value
                }))}
              />
            </label>
            <div className="qc-inbox-reply-actions">
              <small>{replyValue.length}/3000</small>
              <button
                type="button"
                disabled={!!busy||
                  replyValue.trim()===(item.businessReply??'').trim()}
                onClick={()=>saveBusinessReply(item)}>
                Save reply
              </button>
            </div>
          </div>}
        <footer>
          <a href={'/contractors/'+item.contractorId}>View contractor</a>
          {messages?<>
            <a href={'mailto:'+item.email}>Reply by email</a>
            {!item.isRead&&<button type="button" disabled={!!busy}
              onClick={()=>update(item)}>Mark as read</button>}
          </>:<>
            {item.status!=='approved'&&<button type="button"
              className="qc-inbox-approve" disabled={!!busy}
              onClick={()=>update(item,'approved')}>Approve</button>}
            {item.status!=='rejected'&&<button type="button"
              className="qc-inbox-reject" disabled={!!busy}
              onClick={()=>update(item,'rejected')}>Reject</button>}
          </>}
        </footer>
      </article>;
    })}

    <div className="qc-inbox-pagination">
      <button type="button" disabled={offset===0}
        onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</button>
      <span>Page {Math.floor(offset/50)+1}</span>
      <button type="button" disabled={!result.hasMore}
        onClick={()=>setOffset(offset+50)}>Next</button>
    </div>
  </div>;
}