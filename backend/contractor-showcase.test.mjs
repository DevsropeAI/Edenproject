import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProfile,validateNames,decodeVideo,link,entities
} from './contractor-showcase.mjs';
import {contractorShowcaseRoute,showcaseBodyLimit} from './contractor-showcase-routes.mjs';

const id='a'.repeat(64);
const base='/api/admin/contractor-showcase/'+id;
const uuid='12345678-1234-1234-1234-123456789abc';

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

test('service and area lists are trimmed and de-duplicated',()=>{
  assert.deepEqual(validateNames({names:['Decks',' decks ','','Patios']},'services'),['Decks','Patios']);
  assert.throws(()=>validateNames({names:'Decks'},'services'));
});

test('only the prompt sections are editable lists',()=>{
  assert.deepEqual(Object.keys(entities),['projects','videos','credentials','ideabooks']);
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
  await call('/media/'+uuid);
  await call('/reorder','POST');
  assert.deepEqual(calls.map(item=>item[0]),
    ['get','saveProfile','saveEntity','saveEntity','deleteEntity','uploadMedia','readMedia','reorder']);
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
  assert.equal(showcaseBodyLimit('POST',base+'/profile'),200_000);
});
