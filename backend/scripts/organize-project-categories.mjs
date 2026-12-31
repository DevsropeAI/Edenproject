import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {syncProjectServices} from '../project-service-sync.mjs';
try{process.loadEnvFile(join(process.cwd(),'backend','.env'));}catch(e){if(e.code!=='ENOENT')throw e;}
const {openDatabase}=await import('../db.mjs');
const db=await openDatabase(process.env.EDEN_MYSQL_URL,{initialize:false});
const apply=process.argv.includes('--apply');
const c=await db.getConnection();
try{
  await c.beginTransaction();
  const run=async(sql,...args)=>(await c.execute(sql,args))[0];
  const profiles=await run('SELECT contractor_id AS id,slug FROM contractor_public_profiles ORDER BY contractor_id');
  const report=[];
  for(const profile of profiles){
    await run('SELECT id FROM users WHERE id=? FOR UPDATE',profile.id);
    const before={assignments:await run('SELECT service_id FROM contractor_services WHERE user_id=?',profile.id),lists:await run('SELECT * FROM contractor_list_categories WHERE contractor_id=?',profile.id)};
    report.push({slug:profile.slug,before,...await syncProjectServices(run,profile.id,{apply})});
  }
  if(apply){const dir=join(process.cwd(),'backend','private-backups','service-organization');await mkdir(dir,{recursive:true});await writeFile(join(dir,'categories-'+Date.now()+'.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});await c.commit();}else await c.rollback();
  console.log(JSON.stringify({mode:apply?'apply':'preview',report},null,2));
}catch(e){await c.rollback();console.error(e.message);process.exitCode=1;}finally{c.release();await db.end();}
