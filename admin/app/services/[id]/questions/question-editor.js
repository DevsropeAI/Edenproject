'use client';
import {useEffect,useRef,useState} from 'react';
import {saveServiceQuestions} from '../../../actions';
export default function QuestionEditor({id,initial}){
  const [questions,setQuestions]=useState(initial.questions);
  const [version,setVersion]=useState(initial.version);
  const [selected,setSelected]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const rows=useRef(new Map());
  const focusTarget=useRef(null);
  useEffect(()=>{
    const target=focusTarget.current;
    if(!target)return;
    const row=rows.current.get(target.id);
    if(!row)return;
    focusTarget.current=null;
    row.open=true;
    const field=target.option?row.querySelector('.question-option:last-child input[type=text]'):row.querySelector('textarea');
    (field??row).scrollIntoView({behavior:'smooth',block:'center'});
    field?.focus({preventScroll:true});
  },[questions]);
  const change=(key,patch)=>{setQuestions(list=>list.map(row=>row.id===key?{...row,...patch}:row));setMessage('Unsaved changes');};
  function add(question){focusTarget.current={id:question.id};setQuestions(list=>[...list,{...question,options:[...question.options]}]);setMessage('Unsaved changes');}
  const move=(index,offset)=>{setQuestions(list=>{const next=[...list];[next[index],next[index+offset]]=[next[index+offset],next[index]];return next;});setMessage('Unsaved changes');};
  async function save(event){event.preventDefault();setBusy(true);setMessage('');
    try{const result=await saveServiceQuestions(id,version,questions);if(result.ok){setVersion(result.version);setMessage('Questions saved.');}else setMessage(result.message);}
    catch{setMessage('Could not save. Check your connection and try again.');}finally{setBusy(false);}
  }
  return <form onSubmit={save} className="question-editor">
    {!initial.editable&&<p role="alert">Editing requires database migration 007.</p>}
    <div className="question-toolbar"><label>Default questions<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a default to add back</option>{initial.defaults.filter(q=>!questions.some(row=>row.id===q.id)).map(q=><option key={q.id} value={q.id}>{q.label}</option>)}</select></label>
      <button className="question-secondary" type="button" disabled={!selected||busy||questions.length>=40} onClick={()=>{add(initial.defaults.find(q=>q.id===selected));setSelected('');}}>Add default</button>
      <button className="question-primary" type="button" disabled={busy||questions.length>=40} onClick={()=>add({id:'q'+crypto.randomUUID().replaceAll('-','').slice(0,20),label:'New question',type:'text',required:true,options:[]})}>＋ Add question</button></div>
    <p>Name, phone and customer budget remain required contact/request steps. If their editable default is removed, the required step is still shown.</p>
    {!questions.length&&<p>No extra questions. Customers will still provide the required request details.</p>}
    <fieldset disabled={busy} className="question-list">
    {questions.map((q,index)=><details ref={element=>{if(element)rows.current.set(q.id,element);else rows.current.delete(q.id);}} key={q.id} className="question-row"><summary><span>{index+1}. {q.label}</span><small>{q.type} · {q.required?'Required':'Optional'}</small></summary><div className="question-row-fields">
      <label>Question<textarea required maxLength={500} value={q.label} onChange={e=>change(q.id,{label:e.target.value})}/></label>
      <div className="question-toolbar"><label>Answer type<select disabled={['contactName','contactEmail','projectAddress'].includes(q.id)} value={q.type} onChange={e=>change(q.id,{type:e.target.value,options:e.target.value==='text'?[]:q.options.length?q.options:['','']})}><option value="text">Text</option><option value="radio">Radio — choose one</option><option value="checkbox">Checkboxes — choose multiple</option></select></label>
      <label className="question-required"><input type="checkbox" checked={q.required} onChange={e=>change(q.id,{required:e.target.checked})}/>Required</label></div>
      {q.type!=='text'&&<section className="question-options" aria-label="Answer options"><h3>Answer options</h3><p>Add each choice in its own box. Customers will {q.type==='radio'?'choose one option':'be able to choose multiple options'}.</p>
        <div className="question-option-list">{q.options.map((option,optionIndex)=><div className="question-option" key={optionIndex}>
          <input type={q.type==='radio'?'radio':'checkbox'} disabled aria-hidden="true" tabIndex={-1}/>
          <input type="text" aria-label={`Option ${optionIndex+1} for ${q.label}`} placeholder={`Option ${optionIndex+1}`} maxLength={150} required value={option} onChange={e=>change(q.id,{options:q.options.map((value,i)=>i===optionIndex?e.target.value:value)})}/>
          <button className="question-icon-button" type="button" aria-label={`Remove option ${optionIndex+1}`} disabled={q.options.length<=2} onClick={()=>change(q.id,{options:q.options.filter((_,i)=>i!==optionIndex)})}>×</button>
        </div>)}</div>
        <button className="question-secondary" type="button" disabled={q.options.length>=30} onClick={()=>{focusTarget.current={id:q.id,option:true};change(q.id,{options:[...q.options,'']});}}>＋ Add another option</button>
        <small>At least two options are required.</small>
      </section>}
      <div className="question-toolbar"><button className="question-secondary" type="button" disabled={!index} onClick={()=>move(index,-1)}>Move up</button><button className="question-secondary" type="button" disabled={index===questions.length-1} onClick={()=>move(index,1)}>Move down</button><button className="question-secondary" type="button" onClick={()=>{if(window.confirm('Remove this question from new requests? Existing answers will remain.')){setQuestions(questions.filter(row=>row.id!==q.id));setMessage('Unsaved changes');}}}>Remove question</button></div>
    </div></details>)}
    </fieldset>
    <div className="question-save"><span role="status">{message}</span><button className="question-primary" disabled={busy||!initial.editable} type="submit">{busy?'Saving…':'Save questions'}</button></div>
  </form>;
}
