import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {createApi} from './server.mjs';
import {projectDriveUrls,projectYoutubeIds} from './contractor-showcase.mjs';

test('project video links accept YouTube formats and reject other hosts',()=>{
  const id='dQw4w9WgXcQ';
  assert.deepEqual(projectYoutubeIds([
    'https://youtu.be/'+id, 'https://www.youtube.com/watch?v='+id,
    'https://www.youtube.com/shorts/'+id,
  ]),[id]);
  assert.throws(()=>projectYoutubeIds(['https://example.com/watch?v='+id]),{status:400});
  assert.throws(()=>projectYoutubeIds(['https://youtube.com.example.com/watch?v='+id]),{status:400});
});

test('Drive file links retain resource keys and reject folders and unrelated hosts',()=>{
  const id='1ExampleDriveVideoId_123';
  assert.deepEqual(projectDriveUrls([
    'https://drive.google.com/file/d/'+id+'/view?usp=sharing',
    'https://drive.google.com/open?id='+id+'&resourcekey=0-example_key',
  ]),['https://drive.google.com/file/d/'+id+'/view?resourcekey=0-example_key']);
  assert.throws(()=>projectDriveUrls(['https://drive.google.com/drive/folders/'+id]),{status:400});
  assert.throws(()=>projectDriveUrls(['https://drive.google.com.example.com/file/d/'+id+'/view']),{status:400});
});

test('material order uses the listed price and is visible only in its supplier inbox',async t=>{
  const owner='a'.repeat(64), other='b'.repeat(64);
  const item='12345678-1234-1234-1234-123456789abc', order='12345678-1234-1234-1234-123456789abd';
  const material={id:item,priceCents:1250,name:'Paver',slug:'supplier-a'};
  const orders=new Map();
  const db={execute:async(sql,args)=>{
    if(sql.startsWith('INSERT INTO contractor_materials')){
      assert.equal(args[1],owner);
      assert.deepEqual(args.slice(7),[0,'/api/service-images/'+'a'.repeat(64)+'.webp',1,1]);
      return [{affectedRows:1}];
    }
    if(sql.startsWith('UPDATE contractor_materials SET published=1')){
      assert.match(sql,/WHERE contractor_id=\? AND published=0/);
      assert.deepEqual(args,[owner]);
      return [{affectedRows:2}];
    }
    if(sql.startsWith('SELECT material_id')){
      const row=orders.get(args[0]);
      return [row?[row]:[]];
    }
    if(sql.startsWith('INSERT INTO contractor_material_orders')){
      assert.match(sql,/p\.published=1/);
      assert.match(sql,/m\.published=1 AND m\.id=\? AND m\.price_cents=\?/);
      const [id,quantity,,email,,,,requested,priceCents]=args;
      if(requested!==item||priceCents!==material.priceCents)return [{affectedRows:0}];
      orders.set(id,{id,quantity,email,material:item,priceCents,owner});
      return [{affectedRows:1}];
    }
    if(sql.includes('FROM users WHERE id'))return [[{id:args[0]}]];
    if(sql.includes('FROM contractor_material_orders WHERE contractor_id'))return [[...orders.values()].filter(row=>row.owner===args[0])];
    if(sql.startsWith('UPDATE contractor_material_orders')){
      const [status,id,requested]=args;
      const row=orders.get(id);
      if(!row||row.owner!==requested)return [{affectedRows:0}];
      row.status=status;
      return [{affectedRows:1}];
    }
    if(sql.includes('FROM contractor_materials m'))return [[material]];
    assert.fail(sql);
  }};
  const server=createApi({db,adminKey:'test-admin',contractorMaterials:true,contractorShowcase:true});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const request=(path,body,key=false)=>fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{
    method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer test-admin'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const details={id:order,priceCents:1250,quantity:3,name:'Buyer',email:'buyer@example.test',
    phone:'4165550100',destination:'Pickup'};
  const checkout='/materials/'+item+'/order', inbox='/admin/contractor-materials/';
  assert.equal((await request(inbox+owner)).status,401);
  assert.equal((await request(inbox+owner+'/publish-all',{})).status,401);
  assert.deepEqual(await (await request(inbox+owner+'/publish-all',{},true)).json(),{published:2});
  assert.equal((await request(inbox+owner+'/items',{name:'Paver',brand:'Supplier A',category:'Pavers',unit:'item',
    priceCents:0,imageUrl:'/api/service-images/'+'a'.repeat(64)+'.webp',published:true,imageImport:true},true)).status,200);
  assert.equal((await request(checkout,{...details,priceCents:0})).status,400);
  assert.equal((await request(checkout,{...details,priceCents:1})).status,409);
  assert.equal((await request(checkout,details)).status,200);
  assert.deepEqual(await (await request(checkout,details)).json(),{id:order});
  assert.equal((await (await request(inbox+owner,null,true)).json()).orders.length,1);
  assert.equal((await (await request(inbox+other,null,true)).json()).orders.length,0);
  assert.equal((await request(inbox+other+'/orders/'+order,{status:'Confirmed'},true)).status,404);
  assert.equal((await request(inbox+owner+'/orders/'+order,{status:'Confirmed'},true)).status,200);
});
