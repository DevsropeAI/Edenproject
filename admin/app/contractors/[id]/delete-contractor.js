'use client';

import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {deleteContractor} from '../../onboarding-actions';
import ui from './showcase.module.css';

export default function DeleteContractor({contractorId,name}){
  const dialog=useRef(null);
  const pending=useRef(false);
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  async function remove(){
    if(pending.current)return;
    pending.current=true;
    setBusy(true);
    setError('');
    try{
      const result=await deleteContractor(contractorId);
      if(!result.ok){setError(result.message);return;}
      dialog.current.close();
      router.replace('/?section=Contractors&result=contractorDeleted');
      router.refresh();
    }catch{
      setError('Could not complete the request. Try deleting again.');
    }finally{
      pending.current=false;
      setBusy(false);
    }
  }

  return <div className={ui.actions}>
    <button type="button" className="button-secondary" onClick={()=>{setError('');dialog.current.showModal();}}>Delete contractor</button>
    <dialog ref={dialog} className={ui.deleteDialog} aria-labelledby="delete-contractor-title"
      onCancel={event=>{if(pending.current)event.preventDefault();}}>
      <h2 id="delete-contractor-title">Delete contractor?</h2>
      <p>This removes <strong>{name}</strong> from the contractor list and takes their public profile offline. Existing jobs and records are kept.</p>
      {error&&<p role="alert" className={ui.error}>{error}</p>}
      <div className={ui.actions}>
        <button type="button" className="button-secondary" autoFocus disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
        <button type="button" className="button-primary" disabled={busy} onClick={remove}>{busy?'Deleting…':'Delete contractor'}</button>
      </div>
    </dialog>
  </div>;
}
