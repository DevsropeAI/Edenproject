import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePhoto,slugify,validateCategory,validateProject,validatePhotoDetails,
  websiteProjectsAdminRoute,websiteProjectsBodyLimit,websiteProjectFilePath,createWebsiteProjects
} from './website-project-catalog.mjs';

const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]).toString('base64');
const id='0a000000-0000-4000-8000-000000000001';

test('slugs follow the name',()=>{
  assert.equal(slugify('Spa-Inspired Bathroom'),'spa-inspired-bathroom');
  assert.equal(slugify('Fire Pit & Fireplace',2),'fire-pit-and-fireplace-2');
  assert.equal(slugify('!!!'),'item');
});

test('photos must be JPEG, PNG or WebP up to 5 MB',()=>{
  assert.equal(decodePhoto(png).mimeType,'image/png');
  assert.throws(()=>decodePhoto(Buffer.from('GIF89a').toString('base64')),{status:400});
  assert.throws(()=>decodePhoto('x'.repeat(8_000_000)),{status:400});
  assert.throws(()=>decodePhoto(''),{status:400});
});

test('category, project and image details are validated',()=>{
  assert.deepEqual(validateCategory({name:' Kitchens ',icon:'kitchen',parentId:id}),{name:'Kitchens',icon:'kitchen',parentId:id});
  assert.equal(validateCategory({name:'Interior'}).parentId,null);
  assert.throws(()=>validateCategory({name:''}),{status:400});
  assert.throws(()=>validateCategory({name:'A',icon:'rocket'}),{status:400});
  assert.throws(()=>validateCategory({name:'A',parentId:'nope'}),{status:400});
  assert.deepEqual(validateProject({title:'Home',categoryId:id,description:'d',published:true}),
    {title:'Home',categoryId:id,description:'d',published:true});
  assert.throws(()=>validateProject({title:'Home'}),{status:400});
  assert.throws(()=>validateProject({title:'',categoryId:id}),{status:400});
  assert.throws(()=>validateProject({title:'Home',categoryId:id,published:'yes'}),{status:400});
  assert.deepEqual(validatePhotoDetails({}),{title:'',description:''});
  assert.throws(()=>validatePhotoDetails({title:'x'.repeat(161)}),{status:400});
});

test('admin routes map to service calls',async()=>{
  const calls=[];
  const service=new Proxy({},{get:(_,name)=>(...args)=>{calls.push([name,...args]);return Promise.resolve({ok:true});}});
  const read=()=>Promise.resolve({b:1});
  const route=(method,path)=>websiteProjectsAdminRoute({service,path,method,read});
  await route('GET','/api/admin/website-projects');
  await route('POST','/api/admin/website-projects/categories');
  await route('DELETE','/api/admin/website-projects/categories/'+id);
  await route('POST','/api/admin/website-projects/projects/'+id+'/photos');
  await route('POST','/api/admin/website-projects/projects/'+id+'/photos/reorder');
  await route('DELETE','/api/admin/website-projects/projects/'+id+'/photos/'+id);
  assert.deepEqual(calls.map(call=>call[0]),
    ['overview','createCategory','deleteCategory','addPhoto','reorderPhotos','deletePhoto']);
  assert.equal(route('GET','/api/admin/other'),undefined);
  assert.throws(()=>route('PUT','/api/admin/website-projects/projects'),{status:404});
});

test('body limits allow photo uploads only where needed',()=>{
  assert.equal(websiteProjectsBodyLimit('POST','/api/admin/website-projects/projects/'+id+'/photos'),7_500_000);
  assert.equal(websiteProjectsBodyLimit('POST','/api/admin/website-projects/categories/'+id),7_500_000);
  assert.equal(websiteProjectsBodyLimit('POST','/api/admin/website-projects/projects/'+id),100_000);
});

test('public file paths',()=>{
  assert.deepEqual(websiteProjectFilePath('/api/website-projects/photo/'+id),['photo',id]);
  assert.deepEqual(websiteProjectFilePath('/api/website-projects/category-image/'+id),['category-image',id]);
  assert.equal(websiteProjectFilePath('/api/website-projects/photo/../x'),null);
});

test('service reports 503 until migration 012 is applied',async()=>{
  const service=createWebsiteProjects({db:null,enabled:false});
  await assert.rejects(service.publicCatalog(),{status:503});
  await assert.rejects(service.overview(),{status:503});
});

test('categories can only be deleted after both projects and subcategories are removed',async()=>{
  for(const blocked of ['projects','subcategories',null]){
    let deleted=false;
    const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},execute:async(sql)=>{
      if(sql.includes('WHERE id=? FOR UPDATE'))return [[{id,image_key:null}]];
      if(sql.startsWith('SELECT id FROM website_project_categories'))return [blocked==='subcategories'?[{id}]:[]];
      if(sql.startsWith('SELECT id FROM website_projects'))return [blocked==='projects'?[{id}]:[]];
      if(sql.startsWith('DELETE')){deleted=true;return [{affectedRows:1}];}
      throw Error(sql);
    }};
    const service=createWebsiteProjects({enabled:true,db:{getConnection:async()=>c}});
    if(blocked)await assert.rejects(service.deleteCategory(id),{status:409});
    else assert.deepEqual(await service.deleteCategory(id),{deleted:true});
    assert.equal(deleted,blocked===null);
  }
});
