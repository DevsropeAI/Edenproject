'use client';
import {Children,cloneElement,isValidElement,useState} from 'react';

export function AdminIcon({href='',name=''}){
  const key=(href+' '+name).toLowerCase();
  let paths=['M3 3h7v7H3z','M14 3h7v7h-7z','M3 14h7v7H3z','M14 14h7v7h-7z'];
  if(/customer|contractor|lead|verification|team/.test(key))paths=['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2','M16 3a4 4 0 0 1 0 8','M22 21v-2a4 4 0 0 0-3-3.87','M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0'];
  else if(/\/security/.test(key))paths=['M6 10h12v11H6z','M8 10V7a4 4 0 0 1 8 0v3','M12 14v3'];
  else if(/\/email|section=messages/.test(key))paths=['M3 5h18v14H3Z','m3 5 9 8 9-8'];
  else if(/section=reviews/.test(key))paths=['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z'];
  else if(/\/backups/.test(key))paths=['M3 5c0-4 18-4 18 0s-18 4-18 0','M3 5v7c0 4 18 4 18 0V5','M3 12v7c0 4 18 4 18 0v-7'];
  else if(/time-clock/.test(key))paths=['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18','M12 7v5l3 2'];
  else if(/schedule|calendar/.test(key))paths=['M8 2v4m8-4v4','M3 10h18','M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z'];
  else if(/task/.test(key))paths=['m3 6 2 2 4-4','M13 6h8','m3 16 2 2 4-4','M13 16h8'];
  else if(/project|orders/.test(key))paths=['M3 7h7l2 2h9v11H3Z','M3 7V4h6l3 3'];
  else if(/quotation|payment|service|support/.test(key))paths=['M6 3h9l4 4v14H6Z','M14 3v5h5','M9 12h7m-7 4h7'];
  else if(/content|website/.test(key))paths=['M3 3h18v18H3Z','m3 16 5-5 4 4 3-3 6 6','M15 7h.01'];
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths.map((d,i)=><path d={d} key={i}/>)}</svg>;
}
function decorate(children){return Children.map(children,child=>{
  if(!isValidElement(child))return child;
  if(child.type==='a'){
    const label=Children.toArray(child.props.children).filter(value=>typeof value==='string').join(' ').trim()||child.props.href;
    return cloneElement(child,{title:label,'aria-label':label},<><AdminIcon href={child.props.href}/><span className="admin-nav-label">{child.props.children}</span></>);
  }
  if(child.type==='nav')return cloneElement(child,{},decorate(child.props.children));
  return child;
});}
export default function AdminSidebar({children}){
  const [collapsed,setCollapsed]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const primary=[['/','Overview'],['/operations?view=projects','Projects'],['/operations?view=leads','Leads'],['/operations?view=tasks','Tasks'],['/operations?view=schedule','Schedule'],['/email','Email'],['/time-clock','Time clock'],['/branding','Logo & flyers']];
  return <aside className={'admin-sidebar'+(collapsed?' admin-sidebar--collapsed':'')}>
    <div className="admin-sidebar-brand"><a href="/" aria-label="Quality Copilot admin home"><span className="admin-brand-mark">Q</span><span className="admin-brand-name">Quality Copilot<small>Operations workspace</small></span></a><button type="button" onClick={()=>setCollapsed(!collapsed)} aria-label={collapsed?'Expand navigation':'Collapse navigation'} aria-expanded={!collapsed}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={collapsed?'m9 6 6 6-6 6':'m15 6-6 6 6 6'}/></svg></button></div>
    <nav className="admin-primary-rail" aria-label="Main navigation">{primary.map(([href,label])=><a key={href} href={href} title={label}><AdminIcon href={href} name={label}/><span>{label}</span></a>)}<button type="button" aria-expanded={menuOpen} aria-controls="admin-all-tools" onClick={()=>setMenuOpen(!menuOpen)}><AdminIcon name="company"/><span>{menuOpen?'Close menu':'All tools'}</span></button></nav>
    <div id="admin-all-tools" className={'admin-sidebar-links'+(menuOpen?' admin-sidebar-links--open':'')}>{decorate(children)}{decorate(<nav><a href="/team">Team Members</a><a href="/subcontractor-applications">Subcontractor Applications</a><a href="/backups">Backups</a><a href="/security">Change password</a><a href="/sales-funnel">Sales Funnel</a><a href="/resources?kind=library">Library</a><a href="/resources?kind=training">Training</a></nav>)}</div>
    <div className="admin-sidebar-account"><span className="admin-avatar">A</span><span className="admin-nav-label"><strong>Administrator</strong><small>Admin access</small></span></div>
  </aside>;
}
export function AdminPageHeader({children}){return <header className="admin-control-header"><div><span>PROJECT & LEAD MANAGEMENT</span><h1>Admin Control Center</h1></div><div className="admin-header-actions">{children}<span className="admin-header-divider"/><span className="admin-header-avatar" aria-label="Signed in as administrator">A</span></div></header>;}
