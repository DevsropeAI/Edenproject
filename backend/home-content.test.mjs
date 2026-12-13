import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateHomeContent,createHomeContent} from './home-content.mjs';
const sample={kind:'idea',title:'Invented sample',caption:'Original sample',coverUrl:'',media:[{id:'p1',url:'',caption:'Sample picture'}],body:[],active:true,sortOrder:0};
test('guest reads published feed only; saved items and writes require customer access',async()=>{
  const queries=[];
  const store=createHomeContent(async(sql)=>{queries.push(sql);return sql.includes('information_schema')?[{},{}]:[];});
  assert.deepEqual(await store.route({path:'/api/home-content',method:'GET',publicRead:true}),[]);
  assert.match(queries.at(-1),/WHERE active=1/);
  await assert.rejects(store.route({path:'/api/home-saved',method:'GET',publicRead:true}),{status:403});
  await assert.rejects(store.route({path:'/api/home-content',method:'POST',publicRead:true}),{status:403});
});
test('home content validates image slots, article blocks and publication fields',()=>{
  assert.equal(validateHomeContent(sample).media.length,1);
  assert.equal(validateHomeContent({...sample,kind:'blog',body:[{type:'paragraph',text:'Original writing'},{type:'image',url:'',caption:'Placeholder'}]}).body.length,2);
  for(const change of [{title:''},{kind:'html'},{active:'yes'},{coverUrl:'javascript:alert(1)'},{body:[{type:'html',text:'unsafe'}]},{media:[{id:'p1',url:'file:///secret',caption:''}]},{sortOrder:1.5}])assert.throws(()=>validateHomeContent({...sample,...change}),{status:400});
});
test('customers cannot write home posts and contractors cannot read the customer feed',async()=>{
  const store=createHomeContent(async()=>[{},{ }]);
  await assert.rejects(store.route({path:'/api/home-content',method:'POST',user:{role:'customer',id:'u'},read:async()=>sample}),{status:405});
  await assert.rejects(store.route({path:'/api/home-content',method:'GET',user:{role:'contractor',id:'u'}}),{status:403});
});
test('saving and removing photos is scoped to the caller and validates the photo key',async()=>{
  const calls=[];
  const store=createHomeContent(async(sql,...args)=>{
    calls.push([sql,...args]);
    if(sql.includes('information_schema'))return [{},{}];
    if(sql.startsWith('SELECT * FROM home_content'))return [{...sample,id:5,kind:'idea',media:sample.media}];
    return {affectedRows:1};
  });
  assert.deepEqual(await store.route({path:'/api/home-saved',method:'POST',user:{role:'customer',id:'owner'},read:async()=>({contentId:5,mediaId:'p1'})}),{saved:true});
  assert.deepEqual(calls.at(-1).slice(1),['owner',5,'p1']);
  await store.route({path:'/api/home-saved',method:'POST',user:{role:'customer',id:'owner'},read:async()=>({contentId:5,mediaId:'p1',saved:false,userId:'someone-else'})});
  assert.match(calls.at(-1)[0],/DELETE.*WHERE user_id=\?/);
  assert.deepEqual(calls.at(-1).slice(1),['owner',5,'p1']);
  await assert.rejects(store.route({path:'/api/home-saved',method:'POST',user:{role:'customer',id:'owner'},read:async()=>({contentId:5,mediaId:'unknown'})}),{status:400});
});
test('unpublished content stays hidden and a missing migration fails clearly',async()=>{
  const sql=[];
  const store=createHomeContent(async query=>{sql.push(query);return query.includes('information_schema')?[{},{}]:[];});
  await store.route({path:'/api/home-content',method:'GET',user:{role:'customer',id:'owner'}});
  assert.match(sql.at(-1),/WHERE active=1/);
  const pending=createHomeContent(async()=>[]);
  await assert.rejects(pending.route({path:'/api/home-content',method:'GET',user:{role:'customer',id:'owner'}}),{status:503});
});
