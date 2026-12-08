'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {resendAssignmentEmail} from './actions';
export default function AssignmentEmailStatus({record}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');const router=useRouter();
  if(!record.assignmentEmailStatus)return null;
  return <div className="assignment-email-status"><p>Contractor assignment email: {record.assignmentEmailStatus}</p>
    {record.status==='searching'&&<button type="button" className="button-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{const result=await resendAssignmentEmail(record.id);setMessage(result.message);if(result.ok)router.refresh();}catch{setMessage('Could not send the email. Please retry.');}finally{setBusy(false);}}}>{busy?'Sending…':'Resend assignment email'}</button>}
    {message&&<p role="status">{message}</p>}
  </div>;
}
