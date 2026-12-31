// Run on the VPS from the Edenproject directory. Default mode only previews.
import {readFile,writeFile,mkdir,copyFile,lstat} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';

const columns={
  contractor_showcase_projects:['id','contractor_id','name','sort_order','created_at','updated_at','tags','youtube_ids','drive_video_urls'],
  contractor_showcase_media:['id','contractor_id','owner_type','owner_id','media_type','storage_key','mime_type','size_bytes','sort_order','created_at','photo_title'],
};
export function validateRecovery(data){
  if(data.format!==1||!/^[a-f0-9]{64}$/.test(data.contractorId)||!Array.isArray(data.projects)||!data.projects.length||!Array.isArray(data.media))throw Error('Invalid recovery package.');
  const projectIds=new Set(data.projects.map(p=>p.id));
  if(projectIds.size!==data.projects.length)throw Error('Duplicate project IDs.');
  for(const p of data.projects)if(p.contractor_id!==data.contractorId||!/^[-a-f0-9]{36}$/.test(p.id))throw Error('Invalid project owner.');
  const mediaIds=new Set();
  for(const m of data.media){
    if(m.contractor_id!==data.contractorId||!projectIds.has(m.owner_id)||!['project_image','project_cover','project_video'].includes(m.owner_type)||!/^[-a-f0-9]{36}$/.test(m.id)||mediaIds.has(m.id)||!/^[-a-f0-9]{36}\.(jpg|jpeg|png|webp|mp4|mov|webm)$/.test(m.storage_key)||!data.files[m.storage_key]||!/^[a-f0-9]{64}$/.test(data.files[m.storage_key].hash))throw Error('Invalid media relationship.');
    mediaIds.add(m.id);
  }
  return data;
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function recover({db,data,packageDir,mediaDir,apply=false,auditDir}){
  validateRecovery(data);
  // Verify every source before making any DB or file changes.
  for(const m of data.media){
    const file=join(packageDir,'files',m.storage_key),stat=await lstat(file);
    if(!stat.isFile())throw Error('Recovery source is not a regular file.');
    const bytes=await readFile(file);
    if(bytes.length!==m.size_bytes||hash(bytes)!==data.files[m.storage_key].hash)throw Error('Recovery source checksum mismatch: '+m.id);
  }
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    const [[user]]=await c.execute('SELECT id FROM users WHERE id=? AND contractor=1 FOR UPDATE',[data.contractorId]);
    const [[profile]]=await c.execute('SELECT contractor_id,slug FROM contractor_public_profiles WHERE contractor_id=?',[data.contractorId]);
    if(!user||!profile||profile.slug!==data.slug)throw Error('Live contractor identity differs. Nothing was restored.');
    const before={};
    for(const table of Object.keys(columns)){
      const [rows]=await c.execute('SELECT * FROM '+table+' WHERE contractor_id=?',[data.contractorId]);before[table]=rows;
    }
    const addProjects=[],addMedia=[];
    for(const p of data.projects){
      const [[exists]]=await c.execute('SELECT id,contractor_id FROM contractor_showcase_projects WHERE id=?',[p.id]);
      if(exists&&exists.contractor_id!==data.contractorId)throw Error('Project ID belongs to a different account.');
      if(!exists)addProjects.push(p);
    }
    for(const m of data.media){
      const [[exists]]=await c.execute('SELECT id,contractor_id,owner_id,owner_type,storage_key FROM contractor_showcase_media WHERE id=?',[m.id]);
      if(exists&&(exists.contractor_id!==data.contractorId||exists.owner_id!==m.owner_id||exists.owner_type!==m.owner_type||exists.storage_key!==m.storage_key))throw Error('Media ID conflict. Existing data is preserved.');
      if(!exists){
        if(m.owner_type==='project_cover'&&before.contractor_showcase_media.some(row=>row.owner_type==='project_cover'&&row.owner_id===m.owner_id))throw Error('Project already has a different cover. Manual review required.');
        addMedia.push(m);
      }
      try{
        const target=join(mediaDir,m.storage_key),info=await lstat(target);
        if(!info.isFile()||hash(await readFile(target))!==data.files[m.storage_key].hash)throw Error('Existing media file differs. It will not be overwritten.');
      }catch(error){if(error.code!=='ENOENT')throw error;}
    }
    const plan={mode:apply?'apply':'preview',existingProjects:before.contractor_showcase_projects.length,projectsToAdd:addProjects.length,mediaRowsToAdd:addMedia.length,expectedProjects:before.contractor_showcase_projects.length+addProjects.length};
    console.log(JSON.stringify(plan,null,2));
    if(!apply){await c.rollback();return plan;}
    await mkdir(auditDir,{recursive:true,mode:0o700});
    await writeFile(join(auditDir,'before-'+Date.now()+'.json'),JSON.stringify(before,null,2),{flag:'wx',mode:0o600});
    await mkdir(mediaDir,{recursive:true,mode:0o700});
    // COPYFILE_EXCL never overwrites an existing file. Identical files are reused.
    for(const m of data.media){
      try{await copyFile(join(packageDir,'files',m.storage_key),join(mediaDir,m.storage_key),1);}
      catch(error){if(error.code!=='EEXIST')throw error;if(hash(await readFile(join(mediaDir,m.storage_key)))!==data.files[m.storage_key].hash)throw Error('Concurrent file conflict.');}
    }
    const nextOrder=Math.max(-1,...before.contractor_showcase_projects.map(p=>Number(p.sort_order)))+1;
    for(const [table,rows] of [['contractor_showcase_projects',addProjects.map((p,i)=>({...p,sort_order:nextOrder+i}))],['contractor_showcase_media',addMedia]]){
      const [schema]=await c.query('SHOW COLUMNS FROM '+table);
      const available=new Set(schema.map(column=>column.Field));
      for(const row of rows){
        for(const key of columns[table])if(!available.has(key)&&row[key]!=null&&row[key]!=='[]'&&row[key]!=='')throw Error('Missing schema column '+key+'. Run the normal application migrations first.');
        const keys=columns[table].filter(k=>available.has(k)&&Object.hasOwn(row,k));
        await c.execute('INSERT INTO '+table+' ('+keys.map(k=>'`'+k+'`').join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')',keys.map(k=>row[k]));
      }
    }
    // Assert existing rows are byte-for-byte unchanged, including names and tags.
    for(const table of Object.keys(columns)){
      const [after]=await c.execute('SELECT * FROM '+table+' WHERE contractor_id=?',[data.contractorId]);
      for(const old of before[table])if(JSON.stringify(after.find(row=>row.id===old.id))!==JSON.stringify(old))throw Error('An existing row changed during recovery. Rolling back.');
    }
    await c.commit();console.log('Recovery committed. Existing rows were preserved.');return plan;
  }catch(error){await c.rollback();throw error;}finally{c.release();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const packageDir=resolve(process.argv.find(a=>a.startsWith('--package='))?.slice(10)||dirname(fileURLToPath(import.meta.url)));
  const projectRoot=process.cwd();
  try{process.loadEnvFile(join(projectRoot,'backend','.env'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const main=async()=>{
    if(!process.env.EDEN_MYSQL_URL)throw Error('Run from Edenproject, where backend/.env contains EDEN_MYSQL_URL.');
    const {openDatabase}=await import(pathToFileURL(join(projectRoot,'backend','db.mjs')).href);
    const db=await openDatabase(process.env.EDEN_MYSQL_URL,{initialize:false});
    try{return await recover({db,data:JSON.parse(await readFile(join(packageDir,'recovery.json'),'utf8')),packageDir,mediaDir:resolve(process.env.QC_SHOWCASE_MEDIA_DIR||join(homedir(),'QualityCopilot-private-media','showcase')),apply:process.argv.includes('--apply'),auditDir:join(projectRoot,'backend','private-backups','ak-recovery-audit')});}finally{await db.end();}
  };
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
