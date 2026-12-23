'use client';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {loadAdminNotifications,readAdminNotifications} from './actions';
import {adminNotificationLink} from './admin-notification-link.mjs';
import {mergeNotificationPage} from './notification-items.mjs';

const Notifications=createContext(null);
export function AdminNotificationRoot({section,targets,children}){
  const [data,setData]=useState({items:[],counts:{},unread:0,hasMore:false,enabled:true});
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[more,setMore]=useState(false);
  const visibleLimit=useRef(10);
  const [category,setCategory]=useState('all');
  function selectCategory(value){visibleLimit.current=10;setLoading(true);setData(previous=>({...previous,items:[],hasMore:false}));setCategory(value);}
  const targetKey=targets.slice(0,500).map(String).join(',');
  useEffect(()=>{
    let disposed=false,busy=false;const seen=new Set();
    async function refresh(){
      if(busy||document.hidden)return;busy=true;
      try{
        let result=await loadAdminNotifications(null,category);
        if(!result.ok)throw Error(result.message);
        if(result.data.enabled&&['Orders','ServiceRequests','OneTimeJobs','LongTermJobs','Verification','Support','Payments'].includes(section)){
          const unreadTargets=targetKey.split(',').filter(id=>id&&!seen.has(id));
          if(unreadTargets.length){
            const read=await readAdminNotifications({section,targets:unreadTargets,throughId:result.data.snapshotId});
            if(read.ok){unreadTargets.forEach(id=>seen.add(id));result=await loadAdminNotifications(null,category);if(!result.ok)throw Error(result.message);}
          }
        }
        if(!disposed){setData(previous=>({...result.data,...mergeNotificationPage(previous,result.data,visibleLimit.current)}));setError('');}
      }catch(error){if(!disposed)setError(error.message||'Could not load notifications.');}
      finally{busy=false;if(!disposed)setLoading(false);}
    }
    refresh();const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);window.addEventListener('profile-inbox-updated',refresh);
    return()=>{disposed=true;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('profile-inbox-updated',refresh);};
  },[section,targetKey,category]);
  async function read(item){
    const result=await readAdminNotifications({ids:[item.id]});
    if(result.ok){const latest=await loadAdminNotifications(null,category);if(latest.ok)setData(previous=>({...latest.data,items:previous.items.map(row=>row.id===item.id?{...row,readAt:new Date().toISOString()}:row),hasMore:previous.hasMore}));}
    else setError('Could not save read status. Please retry.');
  }
  async function showMore(){
    if(more||!data.items.length)return;setMore(true);
    try{const result=await loadAdminNotifications(data.items.at(-1).id,category);if(!result.ok)throw Error(result.message);visibleLimit.current+=10;setData(previous=>({...previous,hasMore:result.data.hasMore,items:[...previous.items,...result.data.items.filter(item=>!previous.items.some(row=>row.id===item.id))]}));setError('');}
    catch(error){setError(error.message||'Could not load older notifications.');}finally{setMore(false);}
  }
  return <Notifications.Provider value={{data,error,loading,more,read,showMore,category,selectCategory}}>{children}</Notifications.Provider>;
}
export function MenuNoticeBadge({section}){
  const context=useContext(Notifications);const count=context?.data.counts[section]??0;
  return count>0?<span className="admin-menu-badge" aria-label={`${count} unread items`}>{count}</span>:null;
}
export function AdminNotificationBell(){
  const context=useContext(Notifications),router=useRouter();
  const [open,setOpen]=useState(false);const root=useRef(null);
  useEffect(()=>{const close=event=>{if(!root.current?.contains(event.target))setOpen(false);};const escape=event=>{if(event.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};},[]);
  if(!context)return null;
  const {data,error,loading,more,read,showMore,category,selectCategory}=context;
  return <div className="admin-notifications" ref={root}>
    <button type="button" className={'admin-notification-bell'+(data.unread?' has-unread':'')} aria-label={data.unread?`Notifications, ${data.unread} unread`:'Notifications'} aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      {data.unread>0&&<span className="admin-notification-count">{data.unread>99?'99+':data.unread}</span>}
    </button>
    {open&&<section className="admin-notification-popover" aria-label="Notification history">
      <div className="admin-notification-heading"><h2>Notifications</h2><button type="button" onClick={()=>setOpen(false)} aria-label="Close notifications">×</button></div>
      <div role="group" aria-label="Notification types" style={{display:'flex',gap:8,flexWrap:'wrap',padding:'8px 0 16px'}}>{[['all','All'],['quotations','Quotations'],['assignments','Job assignments'],['other','Other']].map(([value,label])=><button key={value} type="button" aria-pressed={category===value} onClick={()=>selectCategory(value)} style={{padding:'8px 12px',borderRadius:20,border:'1px solid #dce5d9',background:category===value?'#81D73F':'white',color:'#182218'}}>{label}</button>)}</div>
      {loading&&<p role="status">Loading notifications…</p>}
      {error&&<p role="alert">{error}</p>}
      {!data.enabled&&<p>Notification history is awaiting database migration 006.</p>}
      {!loading&&data.enabled&&!data.items.length&&<p>No notifications yet.</p>}
      <div className="admin-notification-list">{data.items.map(item=><a key={item.id} href={adminNotificationLink(item)} className={item.readAt?'':'is-unread'} onClick={async event=>{event.preventDefault();await read(item);setOpen(false);router.push(adminNotificationLink(item));}}>
        <span className="admin-notification-status">{!item.readAt&&<span className="admin-unread-dot"/>}</span>
        <span><strong>{item.title}</strong><span>{item.message}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></span>
      </a>)}</div>
      {data.items.length>0&&<button className="admin-notification-more" type="button" disabled={more||!data.hasMore} onClick={showMore}>{more?'Loading…':data.hasMore?'Show 10 more':'All notifications loaded'}</button>}
    </section>}
  </div>;
}
