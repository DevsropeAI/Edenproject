import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile,readdir,rename,stat,unlink,chmod,open} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildIncrementalBackup,backupRoots} from './incremental-backup.mjs';
import {createBackupWriteGate} from './backup-write-gate.mjs';

async function renameWithRetry(source,destination){
  const transient=new Set(['EPERM','EACCES','EBUSY']);

  for(let attempt=0;attempt<6;attempt++){
    try{
      await rename(source,destination);
      return;
    }catch(error){
      if(!transient.has(error.code)||attempt===5){
        throw error;
      }

      await new Promise(resolve=>
        setTimeout(resolve,50*2**attempt)
      );
    }
  }
}

const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const problem=(status,message)=>Object.assign(new Error(message),{status});
export const migrationLock="CONCAT(DATABASE(), ':eden-migrations')";
export async function acquireMaintenanceLock(db,wait=0){
  const c=await db.getConnection();
  try{const [[row]]=await c.query(`SELECT GET_LOCK(${migrationLock}, ?) AS acquired`,[wait]);
    if(Number(row.acquired)!==1)throw problem(409,'A database backup or migration is already running. Try again after it finishes.');
    return c;
  }catch(e){c.release();throw e;}
}
export async function releaseMaintenanceLock(c){
  try{await c.query(`SELECT RELEASE_LOCK(${migrationLock})`);}finally{c.release();}
}
export function dumpConfiguration(databaseUrl,env=process.env){
  const url=new URL(databaseUrl);
  if(url.protocol!=='mysql:')throw Error('MySQL configuration is required.');
  const database=decodeURIComponent(url.pathname.slice(1));
  if(!/^[A-Za-z0-9_]+$/.test(database))throw Error('Unsupported database name for backup.');
  const binary=env.EDEN_MYSQLDUMP_PATH||(env.EDEN_MYSQL_BIN?join(env.EDEN_MYSQL_BIN,process.platform==='win32'?'mysqldump.exe':'mysqldump'):'mysqldump');
  return {database,binary,args:[
    '--host='+url.hostname.replace(/^\[|\]$/g,''),'--port='+(url.port||'3306'),
    '--user='+(env.EDEN_BACKUP_USER||decodeURIComponent(url.username)),
    '--single-transaction','--quick','--skip-lock-tables','--routines','--events','--triggers',
    '--hex-blob','--no-tablespaces','--set-gtid-purged=OFF','--default-character-set=utf8mb4',
    ...(url.searchParams.get('tls')==='true'?['--ssl-mode=VERIFY_IDENTITY']:[]),
  ],env:{...env,MYSQL_PWD:env.EDEN_BACKUP_PASSWORD??decodeURIComponent(url.password)}};
}
export function createDatabaseBackups({db,databaseUrl,directory=process.env.EDEN_BACKUP_DIR||fileURLToPath(new URL('./private-backups/',import.meta.url)),env=process.env,spawnProcess=spawn,timeoutMs=30*60_000,assetRoots=backupRoots(env)}){
  const config=dumpConfiguration(databaseUrl,env),root=resolve(directory);
  const gate=createBackupWriteGate(root);
  const metaPath=id=>join(root,id+'.json'),sqlPath=id=>join(root,id+'.sql');
  async function prepare(){await mkdir(root,{recursive:true,mode:0o700});await chmod(root,0o700);}
  async function save(record){
    const temp=join(root,record.id+'.'+randomUUID()+'.tmp');
    await writeFile(temp,JSON.stringify(record),{
      mode:0o600,
      flag:'wx',
      flush:true
    });

    await renameWithRetry(temp,metaPath(record.id));
  }
  async function load(id){
    if(!validId(id))throw problem(404,'Backup not found.');
    try{return JSON.parse(await readFile(metaPath(id),'utf8'));}catch(e){if(e.code==='ENOENT')throw problem(404,'Backup not found.');throw e;}
  }
  async function newRecord(connection,reason){
    await prepare();
    const [[owner]]=await connection.query('SELECT CONNECTION_ID() AS id');
    const record={id:randomUUID(),database:config.database,reason,status:'creating',createdAt:Date.now(),connectionId:Number(owner.id)};
    await save(record);return record;
  }
  async function perform(connection,record,complete){
    const partial=join(root,record.id+'.partial');
    try{
      // A non-transactional table would invalidate the online snapshot guarantee.
      const [tables]=await connection.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND ENGINE <> 'InnoDB'");
      if(tables.length)throw Error('Backup requires InnoDB tables.');
      await writeFile(partial,'',{flag:'wx',mode:0o600});
      await new Promise((resolveDump,reject)=>{
        let child,timer,failed=false;
        const finish=error=>{if(failed)return;failed=true;clearTimeout(timer);error?reject(error):resolveDump();};
        try{child=spawnProcess(config.binary,[...config.args,'--result-file='+partial,config.database],{env:config.env,shell:false,windowsHide:true,stdio:['ignore','ignore','pipe']});}
        catch{finish(Error('Could not start mysqldump.'));return;}
        // Drain stderr, but never expose database credentials or raw database output.
        child.stderr?.resume();
        child.once('error',()=>finish(Error('Could not start mysqldump.')));
        child.once('close',code=>finish(code===0?null:Error('mysqldump did not complete.')));
        timer=setTimeout(()=>{child.kill('SIGKILL');},timeoutMs);timer.unref?.();
      });
      const file=await stat(partial);if(!file.size)throw Error('Empty SQL backup.');
      const handle=await open(partial,'r+');try{await handle.sync();}finally{await handle.close();}
      await chmod(partial,0o600);
      await renameWithRetry(partial,sqlPath(record.id));
      Object.assign(record,{bytes:file.size});
      if(complete)Object.assign(record,await complete());
      Object.assign(record,{status:'completed',completedAt:Date.now()});await save(record);
      return record;
    }catch(error){
      console.error('[Database Backup] Failed',{
        backupId:record.id,
        code:String(error.code||error.name||'BACKUP_FAILED')
      });

      await unlink(partial).catch(()=>{});
      Object.assign(record,{status:'failed',completedAt:Date.now(),error:'Backup failed. Check disk space, source folders, mysqldump, tar, database privileges and InnoDB tables. Create a new backup to retry.'});
      await save(record);throw problem(503,record.error);
    }
  }
  async function create(){
    const c=await acquireMaintenanceLock(db);let record;
    try{record=await newRecord(c,'manual');}catch(e){await releaseMaintenanceLock(c);throw e;}
    // Work continues after the request returns; state lives on disk across PM2 processes.
    void perform(c,record).catch(()=>{}).finally(()=>releaseMaintenanceLock(c).catch(()=>{}));
    return {backup:record};
  }
  async function createFull(){
    const c=await acquireMaintenanceLock(db);
    let record;
    try{
      record=await newRecord(c,'manual-assets');
      record.mode='incremental';record.progress='Waiting for active saves and uploads';await save(record);
    }catch(error){await releaseMaintenanceLock(c);throw error;}
    void (async()=>{
      let resume;
      try{
        resume=await gate.pause();
        const {backups}=await list(Infinity);
        const previousRecord=backups.find(item=>item.mode==='incremental'&&item.status==='completed');
        let previous=null;
        try{
          if(previousRecord)previous=JSON.parse(await readFile(join(root,previousRecord.id+'.manifest.json'),'utf8'));
          for(const part of previous?.parts??[])await stat(join(root,part+'.tar.gz'));
        }catch(error){
          if(error.code!=='ENOENT')throw error;
          previous=null;
        }
        record.progress='Saving database and checking files';await save(record);
        await perform(c,record,()=>buildIncrementalBackup({id:record.id,root,sql:sqlPath(record.id),previous,roots:assetRoots,
          progress:async(total,added)=>{record.progress='Checked '+total+' files · '+added+' new or changed';await save(record);}
        }));
      }catch(error){
        if(record.status==='creating'){
          record.status='failed';record.completedAt=Date.now();record.error='Full backup failed. Check source folders, available disk space and backup tools, then retry.';
          await save(record);
        }
        console.error('[Full Backup] Failed',{backupId:record.id,code:error.code||error.name});
      }finally{if(resume)await resume();await releaseMaintenanceLock(c);}
    })().catch(error=>console.error('[Full Backup]',error.code||error.name));
    return {backup:record};
  }
  async function snapshot(connection,reason='before-migration'){
    return perform(connection,await newRecord(connection,reason));
  }
  async function list(limit=100){
    await prepare();
    const names=(await readdir(root)).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n));
    const [[lock]]=await db.query(`SELECT IS_USED_LOCK(${migrationLock}) AS owner`);
    const backups=[];
    for(const name of names){
      const r=await load(name.slice(0,-5));
      if(r.database!==config.database)continue;
      if(r.status==='creating'&&Number(lock.owner)!==r.connectionId){r.status='interrupted';r.error='The server stopped before this backup finished. Create a new backup.';}
      const {connectionId,...safe}=r;backups.push(safe);
    }
    backups.sort((a,b)=>b.createdAt-a.createdAt);
    return {database:config.database,backups:backups.slice(0,limit)};
  }
  async function download(id,range){
    const record=await load(id);
    if(record.database!==config.database||record.status!=='completed')throw problem(409,'This backup is not ready to download.');
    const full=record.mode==='incremental';
    const path=full?join(root,id+'.tar.gz'):sqlPath(id);
    const file=await stat(path);
    if(file.size!==(full?record.archiveBytes:record.bytes)||!file.isFile())throw problem(409,'Backup file failed its size check. Create a new backup.');
    let start=0,end=file.size-1;
    if(range){
      const match=/^bytes=(\d+)-(\d*)$/.exec(range);
      if(!match)throw problem(416,'Unsupported download range.');
      start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),end):end;
      if(!Number.isSafeInteger(start)||start>end)throw problem(416,'Download range is outside this file.');
    }
    return {stream:createReadStream(path,{start,end}),bytes:end-start+1,totalBytes:file.size,start,end,status:range?206:200,
      type:full?'application/gzip':'application/sql',
      filename:config.database+'-'+new Date(record.createdAt).toISOString().replace(/[:.]/g,'-')+'-'+id.slice(0,8)+(full?'.tar.gz':'.sql')};
  }
  return {create,createFull,snapshot,list,download,enterMutation:gate.enter};
}
