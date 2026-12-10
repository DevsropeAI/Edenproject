'use client';

import {useEffect,useRef,useState,useId} from 'react';
import styles from './industry-dropdown.module.css';
import questionnaireStyles from './business-questionnaire.module.css';

export default function IndustryDropdown({value,options,onChange}){
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState('');
  const [active,setActive]=useState(-1);

  const root=useRef(null);
  const input=useRef(null);
  const list=useRef(null);
  const listId=useId();

  const filtered=options.filter(item=>
    item.toLowerCase().includes(filter.trim().toLowerCase())
  );

  function close(){
    setOpen(false);
    setFilter('');
    setActive(-1);
  }

  function show(){
    setOpen(true);
    setFilter('');
    setActive(-1);
  }

  function select(item){
    onChange(item);
    close();
  }

  useEffect(()=>{
    if(!open)return;

    function outside(event){
      if(root.current&&!root.current.contains(event.target)){
        close();
      }
    }

    document.addEventListener('pointerdown',outside);
    return ()=>document.removeEventListener('pointerdown',outside);
  },[open]);

  useEffect(()=>{
    if(open&&active>=0){
      list.current?.children[active]?.scrollIntoView({
        block:'nearest'
      });
    }
  },[active,open]);

  function keyboard(event){
    if(event.key==='ArrowDown'){
      event.preventDefault();

      if(!open){
        show();
        setActive(0);
      }else if(filtered.length){
        setActive(previous=>
          Math.min(previous+1,filtered.length-1)
        );
      }

    }else if(event.key==='ArrowUp'){
      event.preventDefault();

      if(!open){
        show();
        setActive(options.length-1);
      }else if(filtered.length){
        setActive(previous=>Math.max(previous-1,0));
      }

    }else if(event.key==='Enter'&&open){
      event.preventDefault();

      if(active>=0&&filtered[active]){
        select(filtered[active]);
      }else{
        close();
      }

    }else if(event.key==='Escape'&&open){
      event.preventDefault();
      close();
    }
  }

  return (
    <div
      ref={root}
      className={styles.dropdown}
      onBlur={event=>{
        if(!event.currentTarget.contains(event.relatedTarget)){
          close();
        }
      }}
    >
      <div className={styles.field}>
        <input
          ref={input}
          id="contractor-main-industry"
          className={
            questionnaireStyles.industryInput+' '+styles.input
          }
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={open?listId:undefined}
          aria-activedescendant={
            open&&active>=0&&filtered[active]
              ?listId+'-'+active
              :undefined
          }
          placeholder="Search or select an industry"
          value={value}
          onFocus={show}
          onClick={()=>{if(!open)show();}}
          onChange={event=>{
            onChange(event.target.value);
            setFilter(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={keyboard}
          maxLength={150}
          required
          autoComplete="off"
        />

        <button
          type="button"
          className={styles.toggle}
          aria-label={open?'Close industries':'Show industries'}
          aria-expanded={open}
          aria-controls={open?listId:undefined}
          onMouseDown={event=>event.preventDefault()}
          onClick={()=>{
            if(open){
              close();
            }else{
              input.current?.focus();
              show();
            }
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={open?styles.rotated:undefined}
          >
            <path d="m6 9 6 6 6-6"/>
          </svg>
        </button>
      </div>

      {open&&(
        <div className={styles.menu}>
          <div
            id={listId}
            ref={list}
            role="listbox"
            aria-label="Available industries"
            className={styles.options}
          >
            {filtered.map((item,index)=>(
              <button
                type="button"
                role="option"
                id={listId+'-'+index}
                key={item}
                tabIndex={-1}
                aria-selected={value===item}
                data-active={active===index}
                className={styles.option}
                onMouseDown={event=>event.preventDefault()}
                onClick={()=>select(item)}
              >
                <span>{item}</span>
                {value===item&&(
                  <span aria-hidden="true">✓</span>
                )}
              </button>
            ))}
          </div>

          {!filtered.length&&(
            <p className={styles.empty} role="status">
              No matching industries. You can use your own entry.
            </p>
          )}
        </div>
      )}
    </div>
  );
}