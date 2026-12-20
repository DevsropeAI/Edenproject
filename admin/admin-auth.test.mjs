import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,rmdir,writeFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {authenticateAdmin,changeAdminPassword,validSession} from './admin-auth.js';

test('password changes persist, reject competing changes and invalidate existing sessions',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'qc-admin-credential-test-'));
  const file=join(directory,'credential.json');
  const settings={
    EDEN_ADMIN_CREDENTIAL_FILE:file,
    EDEN_ADMIN_KEY:'test-api-key',
    EDEN_ADMIN_PASSWORD:'test-initial-password',
  };
  const original=Object.fromEntries(Object.keys(settings).map(name=>[name,process.env[name]]));
  Object.assign(process.env,settings);
  t.after(async()=>{
    for(const [name,value] of Object.entries(original)){
      if(value===undefined)delete process.env[name];
      else process.env[name]=value;
    }
    await rm(file,{force:true});
    await rmdir(directory);
  });
  const oldPassword=settings.EDEN_ADMIN_PASSWORD;
  const expiry=String(Date.now()+60000);
  const legacyToken=expiry+'.'+createHmac('sha256',settings.EDEN_ADMIN_KEY)
    .update(expiry+':'+oldPassword).digest('hex');
  assert.equal(validSession(legacyToken),true);
  assert.equal(await changeAdminPassword(legacyToken,'wrong','test-new-password','test-new-password'),'current');
  assert.equal(await changeAdminPassword(legacyToken,oldPassword,'test-new-password','different-password'),'mismatch');
  assert.equal(await changeAdminPassword(null,oldPassword,'test-new-password','test-new-password'),'session');

  const candidates=['test-new-password-one','test-new-password-two'];
  const results=await Promise.all(candidates.map(password=>changeAdminPassword(legacyToken,oldPassword,password,password)));
  assert.equal(results.filter(result=>result===null).length,1);
  const winner=candidates[results.indexOf(null)];
  const saved=JSON.parse(await readFile(file,'utf8'));
  assert.match(saved.hash,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(saved).includes(winner));
  assert.equal(validSession(legacyToken),false);
  assert.deepEqual(await authenticateAdmin('admin',oldPassword),{error:'credentials'});
  delete process.env.EDEN_ADMIN_PASSWORD;
  const {session}=await authenticateAdmin('admin',winner);
  assert.equal(validSession(session),true);
  await writeFile(file,'invalid');
  assert.equal(validSession(session),false);
  await assert.rejects(authenticateAdmin('admin',winner));
});
