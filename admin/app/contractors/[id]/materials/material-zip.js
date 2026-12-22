'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {readMaterialZip} from '../showcase-zip';
import {importMaterialPhoto} from './actions';

export default function MaterialZip({owner,brand}){
  const router=useRouter(),working=useRef(false);
  const [items,setItems]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function select(event){
    const file=event.target.files?.[0];event.target.value='';
    if(!file)return;
    setItems([]);setMessage('');setBusy(true);
    try{setItems(await readMaterialZip(file));}catch(error){setMessage(error.message);}
    finally{setBusy(false);}
  }
  async function upload(){
    if(working.current)return;
    working.current=true;setBusy(true);
    let completed=0;
    try{
      for(const item of items){
        setMessage('Importing '+(completed+1)+' of '+items.length+'…');
        const form=new FormData();form.set('photo',item.file);
        const result=await importMaterialPhoto(owner,brand,item.title,form);
        if(!result.ok)throw Error(item.path+': '+result.message);
        completed++;
      }
      setMessage('Processed '+completed+' material photos for Shop.');
    }catch(error){setMessage(completed+' processed. '+error.message);}
    finally{
      setItems(items.slice(completed));setBusy(false);working.current=false;
      router.refresh();
    }
  }
  return <details className="record"><summary>Import material photos ZIP</summary>
    <p>One photo per material. The filename becomes the product name. Materials are published automatically, and you can set prices later.</p>
    <label>Material ZIP <input type="file" accept=".zip,application/zip" disabled={busy} onChange={select}/></label>
    {items.length>0&&<>
      <p>{items.length} photos ready · {items.slice(0,4).map(item=>item.title).join(', ')}</p>
      <button type="button" disabled={busy} onClick={upload}>Import to Shop</button>
    </>}
    <p role="status">{message}</p>
  </details>;
}
