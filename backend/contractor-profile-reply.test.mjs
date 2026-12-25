
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(
  new URL('./contractor-profile-engagement.mjs',import.meta.url),
  'utf8'
);

const start=source.indexOf('  async function replyToReview(');
const end=source.indexOf('  async function moderateReview(',start);

assert(start>=0&&end>start);

const contractor='a'.repeat(64);
const id='12345678-1234-4123-8123-123456789abc';

function fixture({
  status='approved',
  exists=true,
  published=true,
  enabled=true
}={}){
  const calls=[];
  const fail=(status,message)=>{
    throw Object.assign(new Error(message),{status});
  };

  const context={
    ready(){
      if(!enabled)fail(503,'Unavailable');
    },
    validateId(value){
      if(value!==id)fail(400,'Invalid ID');
      return value;
    },
    fail,
    transaction:async work=>work(async(sql,...args)=>{
      calls.push({sql,args});

      if(sql.startsWith('SELECT id,moderation_status')){
        return exists?[{id,moderation_status:status}]:[];
      }

      if(sql.startsWith('SELECT id FROM')){
        return published?[{id}]:[];
      }

      if(sql.startsWith('UPDATE')){
        return {affectedRows:1};
      }

      throw Error('Unexpected SQL');
    })
  };

  const reply=vm.runInNewContext(
    source.slice(start,end)+'\nreplyToReview',
    context
  );

  return {reply,calls};
}

test('approved review accepts a business reply',async()=>{
  const {reply,calls}=fixture();
  const result=await reply(contractor,id,{
    businessReply:' Thank you for your feedback. '
  });

  assert.equal(result.success,true);
  assert.equal(result.businessReply,'Thank you for your feedback.');
  assert.equal(calls.length,3);
  assert.equal(
    calls[2].sql,
    'UPDATE contractor_profile_reviews SET business_reply=? WHERE contractor_id=? AND id=?'
  );
  assert.deepEqual(calls[2].args,[
    'Thank you for your feedback.',contractor,id
  ]);
});

test('empty reply removes existing response',async()=>{
  const {reply,calls}=fixture();
  await reply(contractor,id,{businessReply:''});
  assert.equal(calls[2].args[0],'');
});

for(const status of ['pending','rejected']){
  test(status+' review cannot receive a reply',async()=>{
    const {reply,calls}=fixture({status});
    await assert.rejects(
      reply(contractor,id,{businessReply:'Hello'}),
      error=>error.status===409
    );
    assert.equal(calls.length,1);
  });
}

test('another contractor submission is unavailable',async()=>{
  const {reply,calls}=fixture({exists:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===404
  );
  assert.equal(calls.length,1);
  assert.equal(calls[0].args[0],contractor);
});

test('unpublished review cannot receive reply',async()=>{
  const {reply,calls}=fixture({published:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===404
  );
  assert.equal(calls.length,2);
});

for(const value of [null,123,{},'x'.repeat(3001)]){
  test('invalid reply is rejected before SQL',async()=>{
    const {reply,calls}=fixture();
    await assert.rejects(
      reply(contractor,id,{businessReply:value}),
      error=>error.status===400
    );
    assert.equal(calls.length,0);
  });
}

test('disabled engagement cannot write replies',async()=>{
  const {reply,calls}=fixture({enabled:false});
  await assert.rejects(
    reply(contractor,id,{businessReply:'Hello'}),
    error=>error.status===503
  );
  assert.equal(calls.length,0);
});

test('invalid review ID cannot write replies',async()=>{
  const {reply,calls}=fixture();
  await assert.rejects(
    reply(contractor,'invalid',{businessReply:'Hello'}),
    error=>error.status===400
  );
  assert.equal(calls.length,0);
});
