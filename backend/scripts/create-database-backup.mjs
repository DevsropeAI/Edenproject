import {openDatabase} from '../db.mjs';
import {createDatabaseBackups,acquireMaintenanceLock,releaseMaintenanceLock} from '../database-backups.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
const db=await openDatabase(process.env.EDEN_MYSQL_URL,{initialize:false});
let c;
try{
  c=await acquireMaintenanceLock(db,20);
  const service=createDatabaseBackups({db,databaseUrl:process.env.EDEN_MYSQL_URL});
  const result=await service.snapshot(c,'manual');
  console.log(JSON.stringify({id:result.id,database:result.database,status:result.status,bytes:result.bytes}));
}finally{if(c)await releaseMaintenanceLock(c);await db.end();}
