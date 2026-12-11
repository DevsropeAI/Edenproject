'use client';

import {useEffect,useId,useRef,useState} from 'react';
import ui from './showcase.module.css';

// Multi-select dropdown of the main services managed in the admin
// Services section. value is an ordered list of service ids; the first
// one becomes the contractor's primary service.
export default function ServicePicker({label='Main services',options,value,onChange,disabled}){
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState('');
  const root=useRef(null);
  const listId=useId();
  const selected=value.map(id=>options.find(item=>item.id===id)).filter(Boolean);
  const visible=options.filter(item=>item.title.toLowerCase().includes(filter.trim().toLowerCase()));

  useEffect(()=>{
    if(!open)return;
    const close=event=>{if(!root.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==='Escape')setOpen(false);};
    document.addEventListener('mousedown',close);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('mousedown',close);
      document.removeEventListener('keydown',escape);
    };
  },[open]);

  const toggle=id=>onChange(value.includes(id)?value.filter(item=>item!==id):[...value,id]);

  return (
    <div className={ui.picker} ref={root}>
      <span className={ui.label}>{label}</span>
      <button type="button" className={ui.pickerButton} disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        onClick={()=>setOpen(!open)}>
        <span>{selected.length?selected.length+' selected':'Choose main services'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open&&(
        <div className={ui.pickerMenu}>
          <input autoFocus aria-label="Search services" placeholder="Search services…"
            value={filter} onChange={event=>setFilter(event.target.value)}/>
          <ul id={listId} role="listbox" aria-multiselectable="true">
            {visible.map(item=>(
              <li key={item.id} role="option" aria-selected={value.includes(item.id)}>
                <label>
                  <input type="checkbox" checked={value.includes(item.id)} onChange={()=>toggle(item.id)}/>
                  {item.title}
                </label>
              </li>
            ))}
            {!visible.length&&<li className={ui.hint}>{options.length?'No matching services.':'No services yet. Add them in the Services section.'}</li>}
          </ul>
        </div>
      )}
      {selected.length>0&&(
        <div className={ui.chips}>
          {selected.map((item,index)=>(
            <span key={item.id}>
              {item.title}{index===0&&<small> · primary</small>}
              <button type="button" aria-label={'Remove '+item.title} disabled={disabled} onClick={()=>toggle(item.id)}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
