import {cookies} from 'next/headers';
import {redirect,notFound} from 'next/navigation';
import {sessionCookie,validSession} from '../../../../admin-auth';
import {adminRequest} from '../../../admin-api';
import {publishAllMaterials,saveMaterial,saveMaterialOrder} from './actions';
import ui from '../showcase.module.css';
import MaterialZip from './material-zip';

const cad=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'});
function MaterialForm({owner,material={}}){
  return <form className={ui.panel} action={saveMaterial.bind(null,owner,material.id??null)}>
    <div className={ui.form}>
      <label>Material name<input name="name" required maxLength={160} defaultValue={material.name}/></label>
      <label>Brand<input name="brand" required maxLength={120} defaultValue={material.brand}/></label>
      <label>Category<input name="category" required maxLength={120} defaultValue={material.category}/></label>
      <label>Price (CAD)<input name="price" type="number" min="0.01" max="1000000" step="0.01"
        defaultValue={material.priceCents?(material.priceCents/100).toFixed(2):''}/></label>
      <label>Sold per<input name="unit" required maxLength={60} placeholder="Bag, piece, sq. ft." defaultValue={material.unit}/></label>
      <label>Description<textarea name="description" maxLength={2000} defaultValue={material.description}/></label>
      <label>Photo (JPEG, PNG or WebP)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label>
      <input name="existingImage" type="hidden" value={material.imageUrl??''}/>
      {material.imageUrl&&<div>
        <img width="112" alt="" src={material.imageUrl.replace(/^\/api/,'')}/>
        <label><input name="removeImage" type="checkbox"/> Remove current photo</label>
      </div>}
    </div>
    <button className="button-primary">Save material</button>
  </form>;
}

export default async function MaterialAdmin({params,searchParams}){
  if(!validSession((await cookies()).get(sessionCookie)?.value))redirect('/login');
  const {id}=await params;
  if(!/^[a-f0-9]{64}$/.test(id))notFound();
  const notice=await searchParams;
  let data, name;
  try{
    const result=await Promise.all([adminRequest('/contractor-materials/'+id),adminRequest('/contractor-showcase/'+id+'/sections/business')]);
    data=result[0];name=result[1].profile.businessName;
  }catch(error){
    return <main><a href={'/contractors/'+id}>← Contractor profile</a><h1>Materials &amp; orders</h1><p role="alert">{error.message}</p></main>;
  }
  return <main>
    <a href={'/contractors/'+id}>← Contractor profile</a>
    <h1>{name} · Materials &amp; orders</h1>
    {notice.saved&&<p role="status">Saved.</p>}
    {notice.error&&<p role="alert">{notice.error}</p>}
    <section className="records">
      <h2>Orders</h2>
      {!data.orders.length&&<p>No material orders yet.</p>}
      {data.orders.map(order=><details key={order.id} className="record">
        <summary>{order.quantity} × {order.name} · {cad.format(order.priceCents*order.quantity/100)} · {order.status}</summary>
        <p>{order.brand} · {order.unit} · {cad.format(order.priceCents/100)} per unit</p>
        <p>{order.customer} · <a href={'mailto:'+order.email}>{order.email}</a> · <a href={'tel:'+order.phone}>{order.phone}</a></p>
        <p>Pickup or delivery details: {order.destination}</p>
        {order.notes&&<p>{order.notes}</p>}
        <p>Order {order.id} · {new Date(order.createdAt).toLocaleDateString('en-CA')}</p>
        <form className="record-actions" action={saveMaterialOrder.bind(null,id,order.id)}>
          <label>Status <select name="status" defaultValue={order.status}>{data.statuses.map(status=><option key={status}>{status}</option>)}</select></label>
          <button>Save status</button>
        </form>
      </details>)}
    </section>
    <section className="records">
      <h2>Materials</h2>
      <p>Materials appear in Shop when the supplier profile is published. Customers can order after you set a price.</p>
      {data.materials.some(material=>!material.published)&&<form action={publishAllMaterials.bind(null,id)}>
        <button type="submit" className="button-primary">Publish all materials to Shop</button>
      </form>}
      <MaterialZip owner={id} brand={name}/>
      <details open={!data.materials.length}><summary>Add material</summary><MaterialForm owner={id}/></details>
      {data.materials.map(material=><details key={material.id} className="record">
        <summary>{material.name} · {material.priceCents?cad.format(material.priceCents/100)+' per '+material.unit:'Price pending'} · {material.published?'Published':'Draft'}</summary>
        <MaterialForm owner={id} material={material}/>
      </details>)}
    </section>
  </main>;
}
