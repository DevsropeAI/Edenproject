import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

import {
  runContractorPublicProfilesMigration
} from '../migrations/contractor-public-profiles.mjs';

const VERSION='010_contractor_public_profiles';

const NEW_TABLES=[
  'contractor_public_profiles',
  'contractor_portfolio_categories',
  'contractor_projects',
  'contractor_portfolio_media',
  'contractor_credentials'
];

if(!process.argv.includes('--approved-local-010')||
   !process.argv.includes('--database=eden')||
   !process.argv.includes('--writers-stopped')){
  throw Error('Explicit local migration approval is required.');
}

process.loadEnvFile(new URL('../.env',import.meta.url));

const url=new URL(process.env.EDEN_MYSQL_URL);

const database=decodeURIComponent(url.pathname.slice(1));
const host=url.hostname.replace(/^\[|\]$/g,'');

if(url.protocol!=='mysql:'||
   !['localhost','127.0.0.1','::1'].includes(host)||
   database!=='eden'){
  throw Error('Only the local eden development database is allowed.');
}

const stamp=new Date().toISOString().replace(/[^0-9]/g,'');
const scratch='eden_public_verify_'+stamp+'_'+randomBytes(3).toString('hex');

const backupDir=path.join(
  os.homedir(),'QualityCopilot-private-backups'
);

fs.mkdirSync(backupDir,{recursive:true,mode:0o700});

const backupFile=path.join(
  backupDir,'eden-before-010-'+stamp+'.sql'
);

const quote=value=>'`'+String(value).replace(/`/g,'``')+'`';

const pool=mysql.createPool(process.env.EDEN_MYSQL_URL);

let scratchPool;
let scratchAdmin;

const scratchAdminUrl=new URL(url.href);
scratchAdminUrl.username='root';
scratchAdminUrl.password=encodeURIComponent(
  process.env.QC_SCRATCH_MYSQL_PASSWORD??''
);
scratchAdminUrl.pathname='/';
let stage='Preflight';
let liveStarted=false;

function executable(name){
  const filename=process.platform==='win32'?name+'.exe':name;

  if(process.env.QC_MYSQL_BIN){
    const candidate=path.join(process.env.QC_MYSQL_BIN,filename);

    if(!fs.existsSync(candidate)){
      throw Error('MySQL executable missing: '+filename);
    }

    return candidate;
  }

  if(process.platform==='win32'){
    const root=path.join(
      process.env.ProgramFiles||'C:\\Program Files','MySQL'
    );

    if(fs.existsSync(root)){
      for(const entry of fs.readdirSync(root)){
        const candidate=path.join(root,entry,'bin',filename);
        if(fs.existsSync(candidate))return candidate;
      }
    }
  }

  return filename;
}

const cliArgs=[
  '--no-defaults',
  '--protocol=TCP',
  '--host='+host,
  '--port='+(url.port||'3306'),
  '--user='+decodeURIComponent(url.username),
  '--default-character-set=utf8mb4'
];

if(url.searchParams.get('tls')==='true'){
  cliArgs.push('--ssl-mode=REQUIRED');
}

function runCLI(name,args,stdio,credentials=url){
  const selectedArgs=cliArgs.map(arg=>
    arg.startsWith('--user=')
      ?'--user='+decodeURIComponent(credentials.username)
      :arg
  );

  const result=spawnSync(
    executable(name),
    [...selectedArgs,...args],
    {
      env:{
        ...process.env,
        MYSQL_PWD:decodeURIComponent(credentials.password)
      },
      stdio,
      windowsHide:true,
      timeout:180000
    }
  );

  if(result.error||result.status!==0){
    throw Error(name+' failed. Check executable availability and local database privileges.');
  }
}

async function snapshot(db){
  const [tables]=await db.query(
    `SELECT TABLE_NAME AS name,TABLE_TYPE AS kind
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA=DATABASE()
     ORDER BY TABLE_NAME`
  );

  const output={};

  for(const table of tables){
    if(table.kind!=='BASE TABLE'){
      throw Error('Unexpected database object: '+table.name);
    }

    const name=quote(table.name);

    const [[count]]=await db.query(
      'SELECT CAST(COUNT(*) AS CHAR) AS n FROM '+name
    );

    const [[checksum]]=await db.query(
      'CHECKSUM TABLE '+name+' EXTENDED'
    );

    if(checksum.Checksum==null){
      throw Error('Cannot verify checksum for '+table.name);
    }

    output[table.name]={
      count:String(count.n),
      checksum:String(checksum.Checksum)
    };
  }

  return output;
}

async function registry(db){
  const [rows]=await db.query(
    `SELECT version,CAST(applied_at AS CHAR) AS applied_at
     FROM schema_migrations ORDER BY version`
  );
  return rows;
}

function checkPreserved(before,after){
  for(const name of Object.keys(before)){
    if(name==='schema_migrations')continue;

    assert.deepEqual(
      after[name],before[name],
      'Original table changed: '+name
    );
  }
}

function checkNewTables(before,after){
  const added=Object.keys(after).filter(
    name=>!(name in before)
  ).sort();

  assert.deepEqual(added,[...NEW_TABLES].sort());

  for(const name of NEW_TABLES){
    assert.equal(after[name].count,'0',
      'New table must initially be empty: '+name);
  }
}

async function checkRegistry(before,db){
  const after=await registry(db);

  assert.deepEqual(
    after.filter(row=>row.version!==VERSION),
    before
  );

  assert.equal(
    after.filter(row=>row.version===VERSION).length,
    1
  );
}

async function verifyForeignKeys(db){
  const [rows]=await db.query(
    `SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,
      k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,
      k.REFERENCED_COLUMN_NAME,
      k.REFERENCED_TABLE_SCHEMA,
      k.ORDINAL_POSITION,r.DELETE_RULE
     FROM information_schema.KEY_COLUMN_USAGE k
     JOIN information_schema.REFERENTIAL_CONSTRAINTS r
       ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA
       AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
       AND r.TABLE_NAME=k.TABLE_NAME
     WHERE k.TABLE_SCHEMA=DATABASE()
       AND k.REFERENCED_TABLE_NAME IS NOT NULL
       AND k.TABLE_NAME IN (
         'contractor_public_profiles',
         'contractor_portfolio_categories',
         'contractor_projects',
         'contractor_portfolio_media',
         'contractor_credentials'
       )
     ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,
       k.ORDINAL_POSITION`
  );

  const [[current]]=await db.query(
    'SELECT DATABASE() AS name'
  );

  const groups=new Map();

  for(const row of rows){
    assert.equal(row.DELETE_RULE,'CASCADE');
    assert.equal(row.REFERENCED_TABLE_SCHEMA,current.name);

    const key=row.TABLE_NAME+':'+row.CONSTRAINT_NAME;

    if(!groups.has(key)){
      groups.set(key,{
        table:row.TABLE_NAME,
        parent:row.REFERENCED_TABLE_NAME,
        columns:[],
        referenced:[]
      });
    }

    const group=groups.get(key);
    group.columns.push(row.COLUMN_NAME);
    group.referenced.push(row.REFERENCED_COLUMN_NAME);
  }

  const actual=[...groups.values()].map(group=>
    group.table+'('+group.columns.join(',')+'):'+
    group.parent+'('+group.referenced.join(',')+')'
  ).sort();

  const expected=[
    'contractor_portfolio_categories(contractor_id):contractor_public_profiles(contractor_id)',
    'contractor_projects(contractor_id,category_id):contractor_portfolio_categories(contractor_id,id)',
    'contractor_portfolio_media(contractor_id):contractor_public_profiles(contractor_id)',
    'contractor_portfolio_media(contractor_id,project_id):contractor_projects(contractor_id,id)',
    'contractor_credentials(contractor_id):contractor_public_profiles(contractor_id)'
  ].sort();

  assert.deepEqual(actual,expected);
}

async function testScratchConstraints(db){
  const c=await db.getConnection();

  try{
    await c.beginTransaction();

    const a=randomBytes(32).toString('hex');
    const b=randomBytes(32).toString('hex');

    const slug='migration-test-'+randomBytes(6).toString('hex');

    const category='11111111-1111-4111-8111-111111111111';
    const project='22222222-2222-4222-8222-222222222222';

    await c.execute(
      'INSERT INTO contractor_public_profiles (contractor_id,slug) VALUES (?,?)',
      [a,slug]
    );

    const [[profile]]=await c.execute(
      'SELECT published,show_phone,show_address FROM contractor_public_profiles WHERE contractor_id=?',
      [a]
    );

    assert.equal(Number(profile.published),0);
    assert.equal(Number(profile.show_phone),0);
    assert.equal(Number(profile.show_address),0);

    await assert.rejects(
      c.execute(
        'INSERT INTO contractor_public_profiles (contractor_id,slug) VALUES (?,?)',
        [b,slug]
      ),
      error=>error.code==='ER_DUP_ENTRY'
    );

    await c.execute(
      'INSERT INTO contractor_public_profiles (contractor_id,slug) VALUES (?,?)',
      [b,slug+'-2']
    );

    await c.execute(
      'INSERT INTO contractor_portfolio_categories (id,contractor_id,name) VALUES (?,?,?)',
      [category,a,'Test Patio']
    );

    await assert.rejects(
      c.execute(
        'INSERT INTO contractor_projects (id,contractor_id,category_id,name,description) VALUES (?,?,?,?,?)',
        [project,b,category,'Invalid project','Test']
      ),
      error=>error.code==='ER_NO_REFERENCED_ROW_2'
    );

    await c.execute(
      'INSERT INTO contractor_projects (id,contractor_id,category_id,name,description) VALUES (?,?,?,?,?)',
      [project,a,category,'Test project','Test']
    );

    await assert.rejects(
      c.execute(
        `INSERT INTO contractor_portfolio_media
        (id,contractor_id,project_id,purpose,media_type,
         storage_key,mime_type,size_bytes)
         VALUES (?,?,?,'project','image',?,'image/jpeg',100)`,
        [
          '33333333-3333-4333-8333-333333333333',
          b,project,'scratch-test.jpg'
        ]
      ),
      error=>error.code==='ER_NO_REFERENCED_ROW_2'
    );

    await c.execute(
      'DELETE FROM contractor_public_profiles WHERE contractor_id=?',
      [a]
    );

    const [[remaining]]=await c.execute(
      'SELECT COUNT(*) AS n FROM contractor_projects WHERE contractor_id=?',
      [a]
    );

    assert.equal(Number(remaining.n),0);

    console.log('PASS: Unique slug constraint');
    console.log('PASS: Private-by-default profile');
    console.log('PASS: Cross-contractor category protection');
    console.log('PASS: Cross-contractor media protection');
    console.log('PASS: Cascading project cleanup');

  }finally{
    try{await c.rollback();}
    finally{c.release();}
  }
}

try{
  const [[current]]=await pool.query(
    'SELECT DATABASE() AS name'
  );

  assert.equal(current.name,'eden');

  const oldRegistry=await registry(pool);

  assert.ok(oldRegistry.some(
    row=>row.version==='009_contractor_onboarding'
  ),'Migration 009 is required.');

  assert.ok(!oldRegistry.some(
    row=>row.version===VERSION
  ),'Migration 010 already recorded. Stop and inspect.');

  const [[objects]]=await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA=DATABASE()) AS triggers,
       (SELECT COUNT(*) FROM information_schema.ROUTINES
        WHERE ROUTINE_SCHEMA=DATABASE()) AS routines,
       (SELECT COUNT(*) FROM information_schema.EVENTS
        WHERE EVENT_SCHEMA=DATABASE()) AS events`
  );

  if(Object.values(objects).some(value=>Number(value)!==0)){
    throw Error('Additional database objects require manual backup review.');
  }

  const before=await snapshot(pool);

  for(const table of NEW_TABLES){
    assert.ok(!(table in before),
      'Partial migration detected: '+table);
  }

  console.log('PASS: Local database and migration prerequisites');
  console.log('Original tables: '+Object.keys(before).length);

  stage='Backup';

  const fd=fs.openSync(backupFile,'wx',0o600);

  try{
    runCLI('mysqldump',[
      '--single-transaction',
      '--quick',
      '--skip-lock-tables',
      '--skip-add-locks',
      '--skip-add-drop-table',
      '--skip-triggers',
      '--no-tablespaces',
      '--set-gtid-purged=OFF',
      '--hex-blob',
      database
    ],['ignore',fd,'pipe']);
  }finally{
    fs.closeSync(fd);
  }

  const dump=fs.readFileSync(backupFile);

  assert.ok(dump.length>1024,'Backup unexpectedly small.');

  assert.ok(
    !/^\s*(USE\s|(?:CREATE|DROP|ALTER)\s+DATABASE\s)/im
      .test(dump.toString('utf8')),
    'Unsafe database-level statement found in backup.'
  );

  const hash=createHash('sha256').update(dump).digest('hex');

  fs.writeFileSync(
    backupFile+'.sha256',hash+'\n',
    {flag:'wx',mode:0o600}
  );

  assert.deepEqual(await snapshot(pool),before,
    'Original database changed during backup.');

  console.log('PASS: Backup created');
  console.log('Backup: '+backupFile);
  console.log('Backup bytes: '+dump.length);
  console.log('SHA256: '+hash);

  stage='Scratch restore';

  const [[schema]]=await pool.query(
    `SELECT DEFAULT_CHARACTER_SET_NAME AS charset,
     DEFAULT_COLLATION_NAME AS collation
     FROM information_schema.SCHEMATA
     WHERE SCHEMA_NAME=DATABASE()`
  );

  assert.match(schema.charset,/^[a-zA-Z0-9_]+$/);
  assert.match(schema.collation,/^[a-zA-Z0-9_]+$/);

  scratchAdmin=mysql.createPool(scratchAdminUrl.href);

  const [[adminIdentity]]=await scratchAdmin.query(
    'SELECT CURRENT_USER() AS account'
  );

  console.log('Scratch administrator: '+adminIdentity.account);

  assert.match(scratch,/^eden_public_verify_[0-9]+_[a-f0-9]+$/);
  assert.notEqual(scratch,database);

  await scratchAdmin.query(
    'CREATE DATABASE '+quote(scratch)+
    ' CHARACTER SET '+schema.charset+
    ' COLLATE '+schema.collation
  );

  console.log('Scratch database: '+scratch);

  const input=fs.openSync(backupFile,'r');

  try{
    runCLI('mysql',[
      '--binary-mode',
      '--database='+scratch
    ],[input,'pipe','pipe'],scratchAdminUrl);
  }finally{
    fs.closeSync(input);
  }

  const scratchUrl=new URL(scratchAdminUrl.href);
  scratchUrl.pathname='/'+scratch;

  scratchPool=mysql.createPool(scratchUrl.href);

  const [[scratchIdentity]]=await scratchPool.query(
    'SELECT DATABASE() AS name'
  );

  assert.equal(scratchIdentity.name,scratch);
  assert.notEqual(scratchIdentity.name,database);

  console.log('PASS: Scratch connection isolated from eden');

  assert.deepEqual(
    await snapshot(scratchPool),
    before,
    'Restored database does not match original.'
  );

  assert.equal(
    createHash('sha256')
      .update(fs.readFileSync(backupFile)).digest('hex'),
    hash
  );

  console.log('PASS: Backup restored and verified');
  console.log('PASS: All original row counts and checksums match');

  stage='Scratch migration';

  const first=await runContractorPublicProfilesMigration(
    scratchPool
  );

  assert.equal(first.status,'applied');

  await verifyForeignKeys(scratchPool);
  await testScratchConstraints(scratchPool);

  const scratchAfter=await snapshot(scratchPool);

  checkPreserved(before,scratchAfter);
  checkNewTables(before,scratchAfter);
  await checkRegistry(oldRegistry,scratchPool);

  const second=await runContractorPublicProfilesMigration(
    scratchPool
  );

  assert.equal(second.status,'skipped');

  assert.deepEqual(
    await snapshot(scratchPool),
    scratchAfter
  );

  console.log('PASS: Scratch migration applied');
  console.log('PASS: All five foreign-key relationships verified');
  console.log('PASS: Original scratch data unchanged');
  console.log('PASS: Second migration safely skipped');

  stage='Final local preflight';

  assert.deepEqual(await snapshot(pool),before,
    'Local database changed during scratch testing.');

  console.log('PASS: Local database still matches verified backup');

  stage='Local migration';
  liveStarted=true;

  const result=await runContractorPublicProfilesMigration(pool);

  assert.equal(result.status,'applied');

  await verifyForeignKeys(pool);

  const after=await snapshot(pool);

  checkPreserved(before,after);
  checkNewTables(before,after);
  await checkRegistry(oldRegistry,pool);

  const retry=await runContractorPublicProfilesMigration(pool);

  assert.equal(retry.status,'skipped');
  assert.deepEqual(await snapshot(pool),after);

  console.log('========================================');
  console.log('PASS: LOCAL MIGRATION 010 COMPLETED');
  console.log('PASS: All original application tables preserved');
  console.log('PASS: Five new tables created');
  console.log('PASS: New tables initially empty');
  console.log('PASS: Migration registry verified');
  console.log('PASS: Repeat execution safely skipped');
  console.log('Backup retained: '+backupFile);
  console.log('Scratch retained: '+scratch);
  console.log('No remote database migration performed.');
  console.log('No Git changes performed.');
  console.log('========================================');

}catch(error){
  console.error('STOPPED AT: '+stage);

  console.error(
    error.code
      ?'Error code: '+error.code
      :error instanceof assert.AssertionError
        ?'Verification assertion failed.'
        :error.message
  );

  console.error(
    liveStarted
      ?'Local migration began. Inspect schema state before restarting. Do not automatically restore or delete anything.'
      :'Local migration was not started.'
  );

  console.error('Backup location: '+backupFile);
  console.error('Scratch name: '+scratch);
  process.exitCode=1;

}finally{
  if(scratchPool)await scratchPool.end();
  if(scratchAdmin)await scratchAdmin.end();
  await pool.end();
}