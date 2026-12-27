import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectHomeFeed} from './project-home-feed.mjs';
import {createHomeContent} from './home-content.mjs';

const id=n=>'12345678-1234-1234-1234-'+String(n).padStart(12,'0');
function fixture(){
  const project={id:id(1),name:'Kitchen remodel',contractorId:'a'.repeat(64),contractorName:'Garden Pro',slug:'garden-pro',published:1};
  const media=[2,3,4,5,6].map(n=>({id:id(n),projectId:project.id,contractorId:project.contractorId,caption:'Photo '+n}));
  const posts=[],calls=[];
  let snapshot;
  async function execute(sql,args=[]){
    calls.push({sql,args});
    if(sql.includes('FROM contractor_showcase_projects'))return [[project].filter(item=>!sql.includes('WHERE p.published=1')||item.published)];
    if(sql.includes('FROM contractor_showcase_media'))return [media];
    if(sql.startsWith('SELECT id FROM home_content'))return [posts.map(row=>({id:row.id}))];
    if(sql.startsWith('INSERT INTO home_content')){
      posts.push({id:posts.length+1,kind:'idea',title:args[0],caption:args[1],media:JSON.parse(args[2]),active:args[3],sort_order:args[4],body:[],cover_url:''});
      return [{insertId:posts.length}];
    }
    if(sql.startsWith('UPDATE home_content')){
      Object.assign(posts.find(post=>post.id===args.at(-1)),{title:args[0],media:JSON.parse(args[2])});return [{affectedRows:1}];
    }
    if(sql.startsWith('SELECT * FROM home_content'))return [posts.filter(post=>!sql.includes('WHERE id=')||post.id===args[0])];
    if(sql.includes('information_schema'))return [[{},{}]];
    if(sql.startsWith('INSERT IGNORE INTO home_saved_content'))return [{affectedRows:1}];
    throw Error(sql);
  }
  const db={execute,getConnection:async()=>({execute,
    query:async()=>[[{acquired:1}]],
    beginTransaction:async()=>{snapshot=structuredClone(posts);},
    commit:async()=>{},rollback:async()=>{posts.splice(0,posts.length,...snapshot);},release(){},
  })};
  const service=createProjectHomeFeed({db,photoTitles:true,projectTags:true});
  const selection={projectId:project.id,title:'Featured kitchens',caption:'Kitchen work',photoIds:[id(4),id(2)],active:true,sortOrder:3};
  return {project,media,posts,calls,service,selection,run:async(sql,...args)=>(await execute(sql,args))[0]};
}

test('search uses bound terms, pages projects, and returns their own photos',async()=>{
  const {service,calls}=fixture();
  const result=await service.catalogue(new URLSearchParams({q:'Kitchen Pro',page:'3'}));
  assert.equal(result.projects[0].photos.length,5);
  assert.match(calls[0].sql,/LIMIT 26 OFFSET 75/);
  assert.deepEqual(calls[0].args,['%kitchen%','%pro%']);
  await assert.rejects(service.catalogue(new URLSearchParams({page:'-1'})),{status:400});
});

test('saved project references preserve preview order, refresh slug, and link every project photo',async()=>{
  const {service,selection,posts,project}=fixture();
  await service.save({projects:[selection]});
  assert.deepEqual(posts[0].media.map(photo=>photo.id),selection.photoIds);
  project.slug='renamed-pro';
  const {items}=await service.feed(new URLSearchParams());
  assert.deepEqual(items[0].media.map(photo=>photo.id),selection.photoIds);
  assert.match(items[0].media[0].url,/renamed-pro/);
  assert.equal(items[0].project.photos.length,5);
  assert.equal(items[0].project.contractor.name,'Garden Pro');
  await service.save({projects:[{...selection,title:'Updated heading'}]});
  assert.equal(posts.length,1);
  assert.equal(posts[0].title,'Updated heading');
  project.published=0;
  assert.deepEqual((await service.feed(new URLSearchParams())).items,[]);
});

test('cross-project photos and invalid selections fail, and hidden profiles cannot publish',async()=>{
  const {service,selection,project,media,posts}=fixture();
  media.push({id:id(10),projectId:id(9),contractorId:'b'.repeat(64)});
  await assert.rejects(service.save({projects:[{...selection,photoIds:[id(10)]}]}),{status:400});
  assert.equal(posts.length,0);
  await assert.rejects(service.save({projects:[{...selection,photoIds:[]}]}),{status:400});
  project.published=0;
  await assert.rejects(service.save({projects:[selection]}),{status:409});
});

test('a failed batch rolls back posts created earlier in that same save',async()=>{
  const {service,selection,posts}=fixture();
  await assert.rejects(service.save({projects:[selection,{...selection,projectId:id(20)}]}),{status:404});
  assert.equal(posts.length,0);
});

test('customers can save a project photo beyond the preview; deleted and unpublished sources are rejected',async()=>{
  const {service,selection,run,project,media}=fixture();
  await service.save({projects:[selection]});
  const content=createHomeContent(run,{hydrate:service.hydrate});
  const save=()=>content.route({path:'/api/home-saved',method:'POST',user:{id:'customer',role:'customer'},read:async()=>({contentId:1,mediaId:id(6)})});
  assert.deepEqual(await save(),{saved:true});
  media.pop();
  await assert.rejects(save(),{status:400});
  project.published=0;
  await assert.rejects(save(),{status:404});
});
