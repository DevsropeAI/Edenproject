import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureContractorPublicProfile
} from './contractor-public-profile-identity.mjs';

function fixture(){
  const rows=new Map();

  async function run(sql,...args){
    if(sql.startsWith('SELECT slug')){
      return rows.has(args[0])
        ?[{slug:rows.get(args[0])}]:[];
    }

    if(sql.startsWith('INSERT INTO contractor_public_profiles')){
      if(rows.has(args[0])||
         [...rows.values()].includes(args[1])){
        throw Object.assign(
          Error('Duplicate'),{code:'ER_DUP_ENTRY'}
        );
      }

      rows.set(args[0],args[1]);
      return {affectedRows:1};
    }

    throw Error('Unexpected query');
  }

  return {run,rows};
}

test('creates a stable public profile slug',async()=>{
  const {run}=fixture();
  const id='a'.repeat(64);

  assert.equal(
    await ensureContractorPublicProfile(
      run,id,'James Contractor'
    ),
    'james-contractor'
  );

  assert.equal(
    await ensureContractorPublicProfile(
      run,id,'Updated Business Name'
    ),
    'james-contractor'
  );
});

test('duplicate business names receive unique URLs',async()=>{
  const {run}=fixture();

  await ensureContractorPublicProfile(
    run,'a'.repeat(64),'Unilock'
  );

  assert.equal(
    await ensureContractorPublicProfile(
      run,'b'.repeat(64),'Unilock'
    ),
    'unilock-2'
  );
});

test('the Contractor name can reserve a valid draft URL, including on collision',async()=>{
  const {run}=fixture();
  assert.equal(await ensureContractorPublicProfile(run,'a'.repeat(64),'Contractor'),'contractor-profile');
  assert.equal(await ensureContractorPublicProfile(run,'b'.repeat(64),'Contractor'),'contractor-profile-2');
});

test('slug creation does not publish private profiles',async()=>{
  const run=async(sql,...args)=>{
    if(sql.startsWith('SELECT'))return [];
    assert.match(sql,/VALUES \(\?,\?,FALSE\)/);
    return {affectedRows:1};
  };

  await ensureContractorPublicProfile(
    run,'a'.repeat(64),'Test Business'
  );
});

test('invalid contractor identities are rejected',async()=>{
  await assert.rejects(
    ensureContractorPublicProfile(
      async()=>assert.fail('Unexpected query'),
      'invalid','Test Business'
    )
  );
});
