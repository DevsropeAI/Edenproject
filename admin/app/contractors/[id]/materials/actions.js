'use server';

import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';

async function authorize(owner,id){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  if(!/^[a-f0-9]{64}$/.test(owner)||(id&&!/^[a-f0-9-]{36}$/.test(id)))redirect('/');
}
const post=(path,data)=>adminRequest(path,{method:'POST',body:JSON.stringify(data)});
function finish(owner,message){
  redirect('/contractors/'+owner+'/materials?'+new URLSearchParams(message?{error:message}:{saved:'yes'}));
}
export async function saveMaterial(owner,id,form){
  await authorize(owner,id);
  let error;
  try{
    const price=String(form.get('price')??'');
    if(price&&!/^\d{1,7}(?:\.\d{1,2})?$/.test(price))throw Error('Enter a valid CAD price.');
    let imageUrl=String(form.get('existingImage')??'');
    const photo=form.get('photo');
    if(photo?.size){
      if(photo.size>2*1024*1024)throw Error('Choose a photo up to 2 MB.');
      ({imageUrl}=await post('/service-images',{image:Buffer.from(await photo.arrayBuffer()).toString('base64')}));
    }else if(form.get('removeImage'))imageUrl='';
    const details=Object.fromEntries(['name','brand','category','unit','description'].map(key=>[key,String(form.get(key)??'')]));
    await post('/contractor-materials/'+owner+'/items'+(id?'/'+id:''),{
      ...details,imageUrl,priceCents:Math.round(Number(price)*100),published:true,
    });
  }catch(cause){error=cause.message||'Could not save this material.';}
  finish(owner,error);
}
export async function importMaterialPhoto(owner,brand,name,form){
  await authorize(owner,null);
  try{
    const photo=form.get('photo');
    if(!photo?.size||photo.size>2*1024*1024)throw Error('Choose an image of 2 MB or less.');
    const {imageUrl}=await post('/service-images',{image:Buffer.from(await photo.arrayBuffer()).toString('base64')});
    await post('/contractor-materials/'+owner+'/items',{
      name,brand,category:'Uncategorized',unit:'item',description:'',imageUrl,priceCents:0,published:true,imageImport:true,
    });
    return {ok:true};
  }catch(error){return {ok:false,message:error.message};}
}
export async function publishAllMaterials(owner){
  await authorize(owner,null);
  let error;
  try{await post('/contractor-materials/'+owner+'/publish-all',{});}
  catch(cause){error=cause.message||'Could not publish these materials.';}
  finish(owner,error);
}
export async function saveMaterialOrder(owner,id,form){
  await authorize(owner,id);
  let error;
  try{await post('/contractor-materials/'+owner+'/orders/'+id,{status:form.get('status')});}
  catch(cause){error=cause.message||'Could not update this order.';}
  finish(owner,error);
}
