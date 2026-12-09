'use client';
import {useEffect,useTransition} from 'react';
import {useRouter} from 'next/navigation';

export default function RequestPanelRefresh({section}) {
  const router=useRouter();
  const [pending,startTransition]=useTransition();
  useEffect(()=>{
    if(!['Quotations','Orders','ServiceRequests','OneTimeJobs','LongTermJobs'].includes(section))return;
    const dirty=new Set();
    const edit=event=>{const form=event.target.closest?.('main form');if(form)dirty.add(form);};
    const refresh=()=>{
      for(const form of dirty)if(!form.isConnected)dirty.delete(form);
      if(document.hidden||pending||dirty.size)return;
      startTransition(()=>router.refresh());
    };
    const timer=setInterval(refresh,10000);
    document.addEventListener('input',edit);
    document.addEventListener('change',edit);
    window.addEventListener('focus',refresh);
    return()=>{
      clearInterval(timer);
      document.removeEventListener('input',edit);
      document.removeEventListener('change',edit);
      window.removeEventListener('focus',refresh);
    };
  },[section,router,pending]);
  return null;
}
