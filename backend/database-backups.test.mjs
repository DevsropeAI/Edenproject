import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {Readable} from 'node:stream';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDatabaseBackups,dumpConfiguration,acquireMaintenanceLock,releaseMaintenanceLock} from './database-backups.mjs';
import {runStartupMigrations} from './migrations/startup.mjs';
import {createApi} from './server.mjs';

function fakeDatabase({versions=[],engines=[]}={}){
  let lockOwner=null,nextId=0;const calls=[];
  async function query(sql,params,id){calls.push(sql);
    if(sql.includes('GET_LOCK')){if(lockOwner!==null&&lockOwner!==id)return [[{acquired:0}]];lockOwner=id;return [[{acquired:1}]];}
    if(sql.includes('RELEASE_LOCK')){if(lockOwner===id)lockOwner=null;return [[{released:1}]];}
    if(sql.includes('IS_USED_LOCK'))return [[{owner:lockOwner}]];
    if(sql.includes('CONNECTION_ID'))return [[{id}]];
    if(sql.includes("TABLE_NAME='schema_migrations'"))return [[{TABLE_NAME:'schema_migrations'}]];
    if(sql==='SELECT version FROM schema_migrations')return [versions.map(version=>({version}))];
    if(sql.includes("ENGINE <> 'InnoDB'"))return [engines];

    if(sql.includes('CREATE TABLE IF NOT EXISTS startup_migration_audit')){
      return [{affectedRows:0}];
    }

    if(sql==='SHOW COLUMNS FROM startup_migration_audit'){
      return [[
        'id',
        'migration_version',
        'backup_id',
        'status',
        'started_at_ms',
        'finished_at_ms',
        'error_code'
      ].map(Field=>({Field}))];
    }

    if(sql.includes('INSERT INTO startup_migration_audit')||
       sql.includes('UPDATE startup_migration_audit')){
      return [{affectedRows:1}];
    }

    if(sql==='SELECT version FROM schema_migrations WHERE version=?'){
      return [versions
        .filter(version=>version===params[0])
        .map(version=>({version}))];
    }

    if(sql.includes('INSERT IGNORE INTO schema_migrations')){
      if(!versions.includes(params[0]))versions.push(params[0]);
      return [{affectedRows:1}];
    }
    throw Error('Unexpected SQL: '+sql);
  }
  return {calls,query:(s,p)=>query(s,p,0),execute:async()=>[[]],getConnection:async()=>{const id=++nextId;return {query:(s,p)=>query(s,p,id),execute:(s,p)=>query(s,p,id),release(){calls.push('release');}};}};
}
function dumpProcess({failure=false,hold}={}){
  const calls=[];
  const spawn=(binary,args,options)=>{
    calls.push({binary,args,options});const child=new EventEmitter();child.stderr=Readable.from([]);child.kill=()=>child.emit('close',1);
    void (async()=>{try{if(hold)await hold;const path=args.find(s=>s.startsWith('--result-file=')).slice(14);await writeFile(path,'-- SQL backup\nCREATE TABLE test (id INT);\n');child.emit('close',failure?1:0);}catch{child.emit('close',1);}})();
    return child;
  };return {spawn,calls};
}
async function fixture(t,settings={}){
  const directory=await mkdtemp(join(tmpdir(),'eden-backups-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const db=fakeDatabase(settings),process=dumpProcess(settings);
  const service=createDatabaseBackups({db,databaseUrl:'mysql://test:secret@localhost/eden',directory,env:{PATH:'test'},spawnProcess:process.spawn,assetRoots:settings.assetRoots});
  return {directory,db,service,process};
}
test('dump credentials stay out of arguments and exports include routines, events and triggers',()=>{
  const c=dumpConfiguration('mysql://worker:p%40ss@localhost:3307/eden',{});
  assert.equal(c.env.MYSQL_PWD,'p@ss');assert.equal(c.binary,'mysqldump');
  assert.ok(!c.args.some(s=>s.includes('p@ss')));
  for(const flag of ['--single-transaction','--routines','--events','--triggers','--no-tablespaces'])assert.ok(c.args.includes(flag));
  assert.throws(()=>dumpConfiguration('mysql://worker:p@localhost/--oops',{}));
});

test('full backups finish in the background and support resumable archive downloads',async t=>{
  const {service}=await fixture(t,{assetRoots:[]});
  const {backup}=await service.createFull();
  let completed;
  for(let i=0;i<100;i++){
    completed=(await service.list()).backups.find(item=>item.id===backup.id);
    if(completed.status!=='creating')break;
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  assert.equal(completed.status,'completed');
  assert.deepEqual(completed.parts,[backup.id]);
  const partial=await service.download(backup.id,'bytes=0-9');
  assert.equal(partial.status,206);assert.equal(partial.bytes,10);
  let size=0;for await(const bytes of partial.stream)size+=bytes.length;
  assert.equal(size,10);assert.match(partial.filename,/\.tar\.gz$/);
  await assert.rejects(service.download(backup.id,'bytes=99999999-'),{status:416});
});
test('successful snapshot is downloadable SQL; incomplete exports cannot be downloaded',async t=>{
  const f=await fixture(t);let go;const held=new Promise(r=>go=r),process=dumpProcess({hold:held});
  const service=createDatabaseBackups({db:f.db,databaseUrl:'mysql://test:secret@localhost/eden',directory:f.directory,env:{},spawnProcess:process.spawn});
  const {backup}=await service.create();
  await assert.rejects(service.download(backup.id),{status:409});
  await assert.rejects(service.create(),{status:409});
  go();
  for(let i=0;i<100;i++){const list=await service.list();if(list.backups[0]?.status==='completed')break;await new Promise(r=>setTimeout(r,5));}
  const list=await service.list();
  assert.equal(
    list.backups[0].status,
    'completed',
    JSON.stringify(list.backups[0])
  );
  assert.ok(!('connectionId' in list.backups[0]));
  const file=await service.download(backup.id);let text='';for await(const chunk of file.stream)text+=chunk;
  assert.match(text,/CREATE TABLE test/);assert.match(file.filename,/^eden-.*\.sql$/);
  await assert.rejects(service.download('../../private'),{status:404});
});
test('failed dump is marked failed and cannot be downloaded; lock is released',async t=>{
  const f=await fixture(t,{failure:true});const c=await acquireMaintenanceLock(f.db);
  await assert.rejects(f.service.snapshot(c),{status:503});await releaseMaintenanceLock(c);
  const {backups}=await f.service.list();assert.equal(backups[0].status,'failed');
  await assert.rejects(f.service.download(backups[0].id),{status:409});
  assert.ok(f.db.calls.some(s=>s.includes('RELEASE_LOCK')));
});
test('nontransactional tables block backup rather than claiming a consistent snapshot',async t=>{
  const f=await fixture(t,{engines:[{TABLE_NAME:'legacy'}]});const c=await acquireMaintenanceLock(f.db);
  await assert.rejects(f.service.snapshot(c),{status:503});await releaseMaintenanceLock(c);
  assert.equal(f.process.calls.length,0);
});
test('interrupted backup metadata is identified after its database lock disappears',async t=>{
  const f=await fixture(t);const id='a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12);
  await writeFile(join(f.directory,id+'.json'),JSON.stringify({id,database:'eden',status:'creating',connectionId:999,createdAt:1}));
  assert.equal((await f.service.list()).backups[0].status,'interrupted');
});
test('startup skips applied versions; backup precedes only the pending migration',async()=>{
  const db=fakeDatabase({versions:['013']}),events=[];
  const result=await runStartupMigrations(db,{snapshot:async()=>{events.push('backup');return {id:'backup-1'};}},{
    migrations:[{version:'013',run:()=>assert.fail('Applied migration ran again')},{version:'014',run:async(_,options)=>{
      assert.ok(options.connection);
      events.push('014');
      await options.connection.execute(
        'INSERT IGNORE INTO schema_migrations (version) VALUES (?)',
        ['014']
      );
    }}],log:()=>{},
  });
  assert.deepEqual(events,['backup','014']);assert.deepEqual(result.applied,['014']);
  assert.ok(db.calls.some(s=>s.includes('RELEASE_LOCK')));
});
test('backup failure prevents all migration writes; up-to-date restart does not create another backup',async()=>{
  let writes=0,backups=0;const migrations=[{version:'014',run:async()=>writes++}];
  const service={snapshot:async()=>{backups++;throw Error('Disk full');}};
  await assert.rejects(runStartupMigrations(fakeDatabase(),service,{migrations,log:()=>{}}),/Disk full/);
  assert.equal(writes,0);assert.equal(backups,1);
  await runStartupMigrations(fakeDatabase({versions:['014']}),service,{migrations,log:()=>{}});
  assert.equal(backups,1);
});
test('migration failure prevents later migrations and releases the startup lock',async()=>{
  const db=fakeDatabase(),events=[];
  await assert.rejects(runStartupMigrations(db,{snapshot:async()=>({id:'b'})},{log:()=>{},migrations:[
    {version:'013',run:async()=>{events.push('013');throw Error('Schema incompatible');}},
    {version:'014',run:async()=>events.push('014')},
  ]}),/Schema incompatible/);
  assert.deepEqual(events,['013']);
  const c=await acquireMaintenanceLock(db);await releaseMaintenanceLock(c);
});
test('admin backup listing, creation and streaming downloads all require authentication',async()=>{
  let downloads=0,created=0;const id='a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12);
  const databaseBackups={list:async()=>({backups:[]}),create:async()=>{created++;return {backup:{id}};},download:async()=>{downloads++;return {stream:Readable.from(['SQL']),bytes:3,filename:'eden.sql'};}};
  const server=createApi({db:{execute:async()=>[[]]},adminKey:'test-admin',databaseBackups});server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api/admin/backups',headers={Authorization:'Bearer test-admin','Content-Type':'application/json'};
  try{
    assert.equal((await fetch(base)).status,401);assert.equal((await fetch(base+'/'+id+'/download')).status,401);assert.equal(downloads,0);
    assert.equal((await fetch(base,{headers})).status,200);
    assert.equal((await fetch(base,{headers,method:'POST',body:'{}'})).status,400);assert.equal(created,0);
    assert.equal((await fetch(base,{headers,method:'POST',body:'{"confirm":true}'})).status,200);assert.equal(created,1);
    const response=await fetch(base+'/'+id+'/download',{headers});assert.equal(response.status,200);assert.match(response.headers.get('content-disposition'),/attachment/);assert.equal(await response.text(),'SQL');
  }finally{server.close();server.closeAllConnections();await once(server,'close');}
});
