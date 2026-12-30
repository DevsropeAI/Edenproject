import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  validateProfile,validateNames,decodeVideo,link,entities,createContractorShowcase
} from './contractor-showcase.mjs';
import {contractorShowcaseRoute,showcaseBodyLimit} from './contractor-showcase-routes.mjs';

const id='a'.repeat(64);
const base='/api/admin/contractor-showcase/'+id;
const uuid='12345678-1234-1234-1234-123456789abc';

test('Admin profile and project tabs fetch scoped data without locking the contractor',async()=>{
  const queries=[];
  const execute=async(sql,args)=>{
    queries.push({sql,args});
    if(sql.includes('FROM users WHERE'))return [[{id,name:'Contractor',email:'pro@example.com'}]];
    if(sql.includes('FROM contractor_showcase_profiles'))return [[{business_name:'Garden Pro'}]];
    if(sql.includes('FROM contractor_showcase_projects'))return [[{id:uuid,name:'Patio'}]];
    return [[]];
  };
  const db={getConnection:async()=>({execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}})};
  const showcase=createContractorShowcase({db,enabled:true,reviewsEnabled:true,listCategoriesEnabled:true});
  const profile=await showcase.get(id,'profile');
  assert.equal(profile.account.email,'pro@example.com');
  assert.equal(profile.projects,undefined);
  assert.ok(queries.every(({sql})=>!/FOR UPDATE|contractor_showcase_projects|contractor_profile_reviews|COUNT\(/.test(sql)));
  assert.deepEqual(queries.find(({sql})=>sql.includes('FROM contractor_showcase_media')).args,[id,'cover_photo','video_file','video_thumbnail']);
  queries.length=0;
  const projects=await showcase.get(id,'projects');
  assert.equal(projects.projects[0].name,'Patio');
  assert.equal(projects.ideabooks,undefined);
  assert.deepEqual(queries.find(({sql})=>sql.includes('FROM contractor_showcase_media')).args,[id,'cover_photo','project_cover','project_image','project_video']);
});

test('slug changes retain old URLs, reject reserved names and leave business renames independent',async()=>{
  let slug='garden-pro';
  const reserved=new Map([[slug,id],['another-company','b'.repeat(64)]]);
  const execute=async(sql,args)=>{
    if(sql.includes('FROM users WHERE'))return [[{id,name:'Garden Pro'}]];
    if(sql.includes('FROM contractor_public_profiles p')){
      assert.match(sql,/contractor_profile_slugs.*p\.published=1/);
      return [reserved.get(args[0])===id?[{contractor_id:id,slug}]:[]];
    }
    if(sql.startsWith('SELECT slug FROM contractor_public_profiles'))return [[{slug}]];
    if(sql.startsWith('INSERT INTO contractor_profile_slugs')){
      if(reserved.has(args[0]))throw Object.assign(Error('Duplicate'),{code:'ER_DUP_ENTRY'});
      reserved.set(...args);
    }
    if(sql.startsWith('UPDATE contractor_public_profiles SET slug'))slug=args[0];
    if(sql.includes('FROM contractor_showcase_profiles'))return [[{contractor_id:id,business_category:'Landscaping'}]];
    if(sql.includes('COUNT(*)'))return [[{n:0}]];
    return [[]];
  };
  const db={execute,getConnection:async()=>({execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}})};
  const showcase=createContractorShowcase({db,enabled:true,slugHistoryEnabled:true});
  assert.deepEqual(await showcase.saveSlug(id,{slug:'garden-studio'}),{slug:'garden-studio'});
  await showcase.saveProfile(id,{businessName:'Garden Company'});
  assert.equal((await showcase.publicProfile('garden-pro')).slug,'garden-studio');
  assert.equal((await showcase.publicProfile('garden-studio')).slug,'garden-studio');
  await assert.rejects(showcase.saveSlug(id,{slug:'another-company'}),{status:409});
  await assert.rejects(showcase.saveSlug(id,{slug:'garden-pro'}),{status:409});
  await assert.rejects(showcase.saveSlug(id,{slug:'projects'}),{status:400});
});

test('directory returns public profiles with active service IDs and pictured projects',async()=>{
  const slug='quality-material';
  const db={execute:async sql=>{
    assert.match(sql,/p\.published=1 AND u\.contractor=1 AND u\.blocked=0/);
    if(sql.includes('FROM services service')){
      assert.match(sql,/service\.active=1/);
      return [[{slug,id:'drivewayBuild'}]];
    }
    if(sql.includes('JOIN contractor_showcase_areas'))return [[{slug,name:'Toronto'}]];
    if(sql.includes('JOIN contractor_showcase_projects'))return [[
      {slug,id:uuid,name:'Driveways',tags:'["Pavers"]',image:uuid},
      {slug,id:'no-photo',name:'Other work',image:null}
    ]];
    return [[{slug,name:'Quality Material',category:'Hardscaping',hasLogo:1}]];
  }};
  const showcase=createContractorShowcase({db,enabled:true,projectTagsEnabled:true});
  assert.deepEqual(await showcase.publicDirectory(),{
    professionals:[{slug,name:'Quality Material',category:'Hardscaping',hasLogo:true,serviceIds:['drivewayBuild'],areas:['Toronto']}],
    projects:[{slug,id:uuid,name:'Driveways',tags:['Pavers'],image:uuid}]
  });
});

test('project photo titles follow the ordered photo IDs and are scoped to the project',async()=>{
  const projectId='12345678-1234-1234-1234-123456789abd';
  const secondId='12345678-1234-1234-1234-123456789abe';
  const photos=new Map([[uuid,''],[secondId,'']]);
  const execute=async(sql,args)=>{
    if(sql.includes('FROM users WHERE id=?'))return [[{id}]];
    if(sql.includes('FROM contractor_profiles'))return [[]];
    if(sql.includes('FROM contractor_public_profiles p'))return [[{contractor_id:id,slug:'sample'}]];
    if(sql.includes('FROM contractor_showcase_projects'))return [[{id:projectId,name:'Driveways'}]];
    if(sql.startsWith('SELECT id FROM contractor_showcase_media')){
      assert.deepEqual(args,[id,'project_image',projectId]);
      return [[...photos.keys()].map(id=>({id}))];
    }
    if(sql.startsWith('UPDATE contractor_showcase_media')){
      const [,title,contractorId,ownerType,ownerId,photoId]=args;
      assert.deepEqual([contractorId,ownerType,ownerId],[id,'project_image',projectId]);
      photos.set(photoId,title);
      return [{affectedRows:1}];
    }
    if(sql.includes('FROM contractor_showcase_media')){
      return [[...photos].map(([id,photoTitle])=>({id,photoTitle,ownerType:'project_image',ownerId:projectId}))];
    }
    if(sql.includes('COUNT(*)'))return [[{n:0}]];
    return [[]];
  };
  const db={execute,getConnection:async()=>({
    execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}
  })};
  const showcase=createContractorShowcase({db,enabled:true,projectPhotoTitlesEnabled:true});
  const gallery={kind:'media',ownerType:'project_image',ownerId:projectId};
  await showcase.reorder(id,{...gallery,ids:[secondId,uuid],photoTitles:['Front entry','Driveway pavers']});
  await assert.rejects(showcase.reorder(id,{...gallery,ids:[uuid,projectId],photoTitles:['Wrong','Other project']}),{status:409});
  assert.deepEqual((await showcase.publicProfile('sample')).projects[0].photoTitles,{
    [uuid]:'Driveway pavers',[secondId]:'Front entry'
  });
  await showcase.reorder(id,{...gallery,ids:[uuid,secondId],photoTitles:['','Front entry']});
  assert.deepEqual((await showcase.publicProfile('sample')).projects[0].photoTitles,{[secondId]:'Front entry'});
});

test('project tags and Drive videos round-trip and survive edits from older callers',async()=>{
  const project={id:uuid,name:'Driveway',tags:null,driveVideoUrls:null};
  const execute=async(sql,args)=>{
    if(sql.includes('FROM contractor_public_profiles p'))return [[{contractor_id:id,slug:'example'}]];
    if(sql.includes('FROM users WHERE id=?'))return [[{id}]];
    if(sql.includes('FROM contractor_showcase_profiles'))return [[{contractor_id:id}]];
    if(sql.startsWith('UPDATE contractor_showcase_projects')){
      assert.deepEqual(args.slice(-2),[id,uuid]);
      project.name=args[0];
      if(sql.includes('tags=?'))project.tags=args[1];
      if(sql.includes('drive_video_urls=?'))project.driveVideoUrls=args[1];
      return [{affectedRows:1}];
    }
    if(sql.includes('FROM contractor_showcase_projects')&&sql.startsWith('SELECT id'))return [[project]];
    if(sql.includes('COUNT(*)'))return [[{n:0}]];
    return [[]];
  };
  const db={execute,getConnection:async()=>({
    execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}
  })};
  const showcase=createContractorShowcase({db,enabled:true,projectTagsEnabled:true,projectDriveEnabled:true});
  await showcase.saveEntity(id,'projects',{name:'Driveway',tags:[' Driveway ','driveway','Front   Entry']},uuid);
  const drive='https://drive.google.com/file/d/1ExampleDriveVideoId_123/view?resourcekey=0-example_key';
  await showcase.saveEntity(id,'projects',{name:'Driveway',driveVideoUrls:[drive]},uuid);
  await showcase.saveEntity(id,'projects',{name:'Driveway & walkway'},uuid);
  assert.deepEqual((await showcase.publicProfile('example')).projects[0].tags,['Driveway','Front Entry']);
  assert.deepEqual((await showcase.publicProfile('example')).projects[0].driveVideoUrls,[drive]);
  await assert.rejects(showcase.saveEntity(id,'projects',{name:'Driveway',tags:['x'.repeat(41)]},uuid),{status:400});
  const twentyFiveTags=Array.from({length:25},(_,i)=>'Tag '+i);
  await showcase.saveEntity(id,'projects',{name:'Driveway',tags:twentyFiveTags},uuid);
  assert.deepEqual((await showcase.publicProfile('example')).projects[0].tags,twentyFiveTags);
  await assert.rejects(showcase.saveEntity(id,'projects',{name:'Driveway',tags:[...twentyFiveTags,'Tag 26']},uuid),{status:400});
  await showcase.saveEntity(id,'projects',{name:'Driveway & walkway',tags:[]},uuid);
  assert.deepEqual((await showcase.publicProfile('example')).projects[0].tags,[]);
  await showcase.saveEntity(id,'projects',{name:'Driveway & walkway',driveVideoUrls:[]},uuid);
  assert.deepEqual((await showcase.publicProfile('example')).projects[0].driveVideoUrls,[]);
});

test('profile validation keeps safe links and drops empty other links',()=>{
  const value=validateProfile({
    businessName:' Eden Gardens ',websiteUrl:'https://eden.test',
    xUrl:'',phone:'+1 (555) 123-4567',
    otherSocialLinks:[{label:'YouTube',url:'https://youtube.com/@e'},{label:'Empty',url:''}]
  });
  assert.equal(value.business_name,'Eden Gardens');
  assert.equal(value.website_url,'https://eden.test/');
  assert.deepEqual(value.other_social_links,[{label:'YouTube',url:'https://youtube.com/@e'}]);
  assert.throws(()=>validateProfile({businessName:''}),/business name/);
  assert.throws(()=>validateProfile({businessName:'A',facebookUrl:'javascript:alert(1)'}),/Facebook URL/);
  assert.throws(()=>validateProfile({businessName:'A',phone:'12'}),/phone/);
});

test('list categories store their selected projects and only feature media from those projects',async()=>{
  const other='12345678-1234-1234-1234-123456789abd';
  const photo='12345678-1234-1234-1234-123456789abe';
  const youtube='dQw4w9WgXcQ';
  const projects=[{id:uuid,name:'Patio',youtubeIds:[youtube]},{id:other,name:'Driveway',youtubeIds:[]}];
  let saved;
  const execute=async(sql,args)=>{
    if(sql.includes('FROM users WHERE id=?'))return [[{id}]];
    if(sql.includes('FROM contractor_showcase_projects'))return [projects];
    if(sql.startsWith('SELECT id,owner_id AS projectId'))return [[{id:photo,projectId:other}]];
    if(sql.startsWith('INSERT INTO contractor_list_categories')){
      assert.equal(args[1],id);
      saved={name:args[2],projects:JSON.parse(args[3]),featured:JSON.parse(args[4])};
      return [{affectedRows:1}];
    }
    return [[]];
  };
  const db={getConnection:async()=>({execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}})};
  const showcase=createContractorShowcase({db,enabled:true,projectYoutubeEnabled:true,listCategoriesEnabled:true});
  const videoKey=uuid+':youtube:'+youtube,photoKey=other+':media:'+photo;
  await assert.rejects(showcase.saveListCategory(id,{name:'Summer',projectIds:[uuid],featuredKeys:[photoKey]}),{status:400});
  await showcase.saveListCategory(id,{name:'Summer',projectIds:[uuid,other],featuredKeys:[videoKey,photoKey]});
  assert.deepEqual(saved,{name:'Summer',projects:[uuid,other],featured:[videoKey,photoKey]});
});

test('service and area lists are trimmed and de-duplicated',()=>{
  assert.deepEqual(validateNames({names:['Decks',' decks ','','Patios']},'services'),['Decks','Patios']);
  assert.throws(()=>validateNames({names:'Decks'},'services'));
});

test('only the prompt sections are editable lists',()=>{
  assert.deepEqual(Object.keys(entities),['projects','videos','awards','credentials','ideabooks']);
  assert.equal(link('',''),'');
});

test('video decoding accepts MP4, MOV and WebM signatures only',()=>{
  const mp4=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypisom'),Buffer.alloc(8)]);
  const mov=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypqt  '),Buffer.alloc(8)]);
  const webm=Buffer.concat([Buffer.from([0x1a,0x45,0xdf,0xa3]),Buffer.alloc(8)]);
  assert.equal(decodeVideo(mp4.toString('base64')).mimeType,'video/mp4');
  assert.equal(decodeVideo(mov.toString('base64')).mimeType,'video/quicktime');
  assert.equal(decodeVideo(webm.toString('base64')).mimeType,'video/webm');
  assert.throws(()=>decodeVideo(Buffer.from('not a video').toString('base64')),/MP4/);
});

test('routes dispatch to the showcase service',async()=>{
  const calls=[];
  const showcase=new Proxy({},{get:(_,name)=>(...args)=>{calls.push([name,...args]);return {ok:true};}});
  const read=async()=>({x:1});
  const call=(path,method='GET')=>contractorShowcaseRoute({showcase,path:base+path,method,read});

  await call('');
  await call('/profile','POST');
  await call('/projects','POST');
  await call('/ideabooks/'+uuid,'POST');
  await call('/ideabooks/'+uuid,'DELETE');
  await call('/media','POST');
  await call('/upload-part','POST');
  await call('/media/'+uuid);
  await call('/reorder','POST');
  assert.deepEqual(calls.map(item=>item[0]),
    ['get','saveProfile','saveEntity','saveEntity','deleteEntity','uploadMedia','uploadPart','readMedia','reorder']);
  assert.deepEqual(calls[3],['saveEntity',id,'ideabooks',{x:1},uuid]);

  await assert.rejects(call('/unknown','POST'),{status:404});
  await assert.rejects(call('/reviews','POST'),{status:404});
  await assert.rejects(call('/comments','POST'),{status:404});
  await assert.rejects(call('/projects'),{status:405});
  await assert.rejects(contractorShowcaseRoute({showcase,path:'/api/admin/contractor-showcase/bad',method:'GET',read}),{status:404});
});

test('only media and logo uploads get the large body limit',()=>{
  assert.equal(showcaseBodyLimit('POST',base+'/media'),14_500_000);
  assert.equal(showcaseBodyLimit('POST',base+'/logo'),14_500_000);
  assert.equal(showcaseBodyLimit('POST',base+'/upload-part'),250_000);
  assert.equal(showcaseBodyLimit('POST',base+'/profile'),200_000);
});

test('contractor profile reviews remain private until published and can be edited or deleted',async()=>{
  const rows=new Map();
  const execute=async(sql,args)=>{
    if(sql.includes('FROM contractor_public_profiles p'))return [[{contractor_id:id,slug:'example'}]];
    if(sql.includes('FROM users WHERE id=?'))return [[{id}]];
    if(sql.startsWith('INSERT INTO contractor_profile_reviews')){
      assert.match(sql,/ON DUPLICATE KEY UPDATE/);
      const [contractorId,reviewId,reviewerName,rating,message,businessReply,published]=args;
      rows.set(contractorId+'/'+reviewId,{id:reviewId,reviewerName,rating,message,businessReply,published});
      return [{affectedRows:1}];
    }
    if(sql.includes('FROM contractor_profile_reviews WHERE')&&sql.startsWith('SELECT')){
      const reviews=[...rows].filter(([key])=>key.startsWith(args[0]+'/')).map(([,row])=>row);
      return [sql.includes('AND published=1')?reviews.filter(r=>r.published):reviews];
    }
    if(sql.startsWith('DELETE FROM contractor_profile_reviews')){
      rows.delete(args.join('/'));
      return [{affectedRows:1}];
    }
    if(sql.includes('COUNT(*)'))return [[{n:0}]];
    return [[]];
  };
  const db={execute,getConnection:async()=>({
    execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}
  })};
  const showcase=createContractorShowcase({db,enabled:true,reviewsEnabled:true});
  const draft={reviewerName:'Customer',message:'Great work',published:false};
  const reviewPath=base+'/reviews/'+uuid;
  const action=(method,body)=>contractorShowcaseRoute({showcase,path:reviewPath,method,read:async()=>body});
  await assert.rejects(action('POST',{...draft,rating:6}),{status:400});
  await action('POST',draft);
  assert.deepEqual((await showcase.publicProfile('example')).reviews,[]);
  await action('POST',{...draft,rating:5,businessReply:'Thank you',published:true});
  const [review]= (await showcase.publicProfile('example')).reviews;
  assert.equal(rows.size,1);
  assert.equal(review.rating,5);
  assert.equal(review.businessReply,'Thank you');
  await action('DELETE');
  assert.deepEqual((await showcase.publicProfile('example')).reviews,[]);
});

test('importing a gallery again reuses its ID without overwriting later edits',async()=>{
  const galleries=new Map();
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},
    execute:async(sql,args)=>{
      if(sql.includes('FROM users'))return [[{id}]];
      if(sql.includes('FROM contractor_profiles'))return [[]];
      if(sql.includes('FROM contractor_showcase_profiles'))return [[{contractor_id:id}]];
      if(sql.startsWith('SELECT id FROM contractor_showcase_projects')){
        assert.equal(args[0],id);
        return [galleries.has(args[1])?[{id:args[1]}]:[]];
      }
      if(sql.includes('COUNT(*)'))return [[{n:galleries.size,last:-1}]];
      if(sql.startsWith('INSERT INTO contractor_showcase_projects')){
        assert.ok(!galleries.has(args[0]));
        galleries.set(args[0],args[3]);
        return [{affectedRows:1}];
      }
      assert.fail(sql);
    }};
  const showcase=createContractorShowcase({db:{getConnection:async()=>connection},enabled:true});
  const body={name:'Interior Renovation Portfolio',importId:uuid};
  assert.deepEqual(await showcase.saveEntity(id,'projects',body),{id:uuid});
  galleries.set(uuid,'Renamed Portfolio');
  assert.deepEqual(await showcase.saveEntity(id,'projects',body),{id:uuid});
  assert.deepEqual([...galleries],[[uuid,'Renamed Portfolio']]);
});

test('a cover photo larger than one part is persisted once across upload retries',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'eden-showcase-upload-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const previous=process.env.QC_SHOWCASE_MEDIA_DIR;
  process.env.QC_SHOWCASE_MEDIA_DIR=directory;
  let createContractorShowcase;
  try{({createContractorShowcase}=await import('./contractor-showcase.mjs?chunk-test'));}
  finally{
    if(previous===undefined)delete process.env.QC_SHOWCASE_MEDIA_DIR;
    else process.env.QC_SHOWCASE_MEDIA_DIR=previous;
  }
  const records=new Map();
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},
    execute:async(sql,args)=>{
      if(sql.includes('FROM users'))return [[{id}]];
      if(sql.includes('FROM contractor_profiles'))return [[]];
      if(sql.includes('FROM contractor_showcase_profiles'))return [[{contractor_id:id}]];
      if(sql.startsWith('SELECT id FROM contractor_showcase_media'))return [records.has(args[1])?[{id:args[1]}]:[]];
      if(sql.includes('COUNT(*)'))return [[{n:records.size,bytes:0}]];
      if(sql.includes('ORDER BY sort_order'))return [[]];
      if(sql.includes('INSERT INTO contractor_showcase_media')){
        assert.ok(!records.has(args[0]));
        records.set(args[0],{storage_key:args[5],mime_type:args[6],size_bytes:args[7]});
        return [{affectedRows:1}];
      }
      if(sql.startsWith('SELECT storage_key'))return [[records.get(args[1])]];
      assert.fail(sql);
    }};
  const showcase=createContractorShowcase({db:{getConnection:async()=>connection},enabled:true});
  const bytes=Buffer.alloc(200_000);
  bytes.set([255,216,255]);
  const data=bytes.toString('base64');
  const params={uploadId:uuid,count:2,ownerType:'cover_photo'};
  for(let attempt=0;attempt<2;attempt++){
    await showcase.uploadPart(id,{...params,index:0,data:data.slice(0,240000)});
    assert.equal((await showcase.uploadPart(id,{...params,index:1,data:data.slice(240000)})).id,uuid);
  }
  assert.equal(records.size,1);
  assert.equal((await showcase.readMedia(id,uuid)).data,data);
});
