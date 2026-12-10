import mysql from 'mysql2/promise';
import {readFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {runContractorOnboardingMigration} from '../migrations/runner.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
const source=new URL(process.env.EDEN_MYSQL_URL);
if(!['127.0.0.1','localhost'].includes(source.hostname)||source.pathname!=='/eden')throw Error('Local eden only.');
if(process.env.EDEN_BACKUP_USER!=='root')throw Error('Temporary local root override required.');
const target='eden_onboarding_verify_20261210';
const file=new URL('../data/backups/eden-before-contractor-onboarding-20261210.sql',import.meta.url);
const dump=await readFile(file,'utf8'),size=(await stat(file)).size;
if(!size||/^\s*(?:\/\*!\d+\s*)?(?:USE\s|CREATE\s+DATABASE|DROP\s+DATABASE)/im.test(dump))throw Error('Dump is empty or contains database-switching statements.');
const rootOptions={host:source.hostname,port:Number(source.port||3306),user:process.env.EDEN_BACKUP_USER,password:process.env.EDEN_BACKUP_PASSWORD??''};
const app=mysql.createPool(process.env.EDEN_MYSQL_URL);
const root=await mysql.createConnection(rootOptions);
let scratch;
async function counts(db){
  const [tables]=await db.query('SHOW TABLES');const result={};
  for(const row of tables){const name=Object.values(row)[0];const [[n]]=await db.query('SELECT COUNT(*) AS n FROM '+mysql.escapeId(name));result[name]=Number(n.n);}
  return result;
}
function same(expected,actual,registryChange=0){
  for(const [table,count] of Object.entries(expected))if(table!=='sessions'&&actual[table]!==count+(table==='schema_migrations'?registryChange:0))throw Error('Unexpected count in '+table);
}
try{
  const before=await counts(app);
  const [exists]=await root.execute('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',[target]);
  if(exists.length>1)throw Error('Unexpected scratch lookup.');
  console.log('RESTORE TARGET: '+target);
  if(!exists.length)await root.query('CREATE DATABASE '+mysql.escapeId(target)+' CHARACTER SET utf8mb4');
  scratch=mysql.createPool({...rootOptions,database:target});
  if(Object.keys(await counts(scratch)).length)throw Error('Scratch is not empty.');
  const restored=spawnSync(process.execPath,[new URL('./database-backup.mjs',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'),'restore',file.pathname.replace(/^\/([A-Za-z]:)/,'$1'),target],{env:{...process.env,EDEN_BACKUP_PASSWORD:rootOptions.password},encoding:'utf8'});
  if(restored.status!==0)throw Error('Scratch restore failed: '+restored.stderr);
  console.log(restored.stdout.trim());
  const after=await counts(app),copy=await counts(scratch);
  if(JSON.stringify(before)!==JSON.stringify(after)||JSON.stringify(before)!==JSON.stringify(copy))throw Error('Restore verification counts do not match exactly.');
  console.log(JSON.stringify({backup:file.pathname,bytes:size,edenBefore:before,edenAfter:after,scratch:copy}));
  console.log('SCRATCH MIGRATION',await runContractorOnboardingMigration(scratch));
  console.log('SCRATCH RE-RUN',await runContractorOnboardingMigration(scratch));
  same(copy,await counts(scratch),1);
  same(before,await counts(app));
  console.log('LOCAL TARGET: eden; applying through migration runner and lock.');
  const local=mysql.createPool({...rootOptions,database:'eden'});
  try{
    console.log('LOCAL MIGRATION',await runContractorOnboardingMigration(local));
    const final=await counts(app);same(before,final,1);
    for(const table of ['contractor_profiles','contractor_subservices','contractor_subservice_selections','contractor_agreements']){
      await app.query('SELECT * FROM '+table+' LIMIT 0');
      console.log(table+': '+final[table]+' rows; app account read verified');
    }
    const transaction=await app.getConnection();
    try{
      await transaction.beginTransaction();const user='0'.repeat(64);
      await transaction.execute('INSERT INTO contractor_profiles (user_id,details) VALUES (?,?)',[user,'{}']);
      const [sub]=await transaction.execute('INSERT INTO contractor_subservices (service_id,name) VALUES (?,?)',['test','Invented rollback-only service']);
      await transaction.execute('INSERT INTO contractor_subservice_selections (user_id,subservice_id) VALUES (?,?)',[user,sub.insertId]);
      await transaction.execute('INSERT INTO contractor_agreements (id,contractor_id,snapshot,content_hash) VALUES (?,?,?,?)',['00000000-0000-4000-8000-000000000000',user,'{}','0'.repeat(64)]);
      await transaction.execute('UPDATE contractor_profiles SET version=version+1 WHERE user_id=?',[user]);
      await transaction.execute('UPDATE contractor_subservices SET active=0 WHERE id=?',[sub.insertId]);
      await transaction.execute('UPDATE contractor_agreements SET email_status=? WHERE contractor_id=?',['not_sent',user]);
      await transaction.execute('DELETE FROM contractor_subservice_selections WHERE user_id=?',[user]);
      await transaction.rollback();console.log('App-account read/write checks passed; all test writes rolled back.');
    }catch(error){await transaction.rollback();throw error;}finally{transaction.release();}
    const clean=await counts(app);
    for(const table of ['contractor_profiles','contractor_subservices','contractor_subservice_selections','contractor_agreements'])if(clean[table]!==0)throw Error('Unexpected persisted test rows in '+table);
    const [versions]=await local.query('SELECT version FROM schema_migrations ORDER BY version');
    console.log(JSON.stringify({schema_migrations:versions,originalCountsAfter:final,scratchRetained:target}));
  }finally{await local.end();}
}finally{await app.end();await root.end();if(scratch)await scratch.end();}
