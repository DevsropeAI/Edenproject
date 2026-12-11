// Explicit command: review migration 012 and verify a backup before running.
// node backend/scripts/migrate-website-projects.mjs --approved-local-012 --database=<name>
import mysql from 'mysql2/promise';
import {
  runWebsiteProjectsMigration
} from '../migrations/website-projects.mjs';

if(!process.argv.includes('--approved-local-012')){
  throw Error('Migration requires explicit local approval.');
}

process.loadEnvFile(new URL('../.env',import.meta.url));

const url=new URL(process.env.EDEN_MYSQL_URL);

if(url.protocol!=='mysql:'||
   !['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
  throw Error('Remote database migration refused.');
}

const database=decodeURIComponent(url.pathname.slice(1));

if(!database||!process.argv.includes('--database='+database)){
  throw Error('Explicit database confirmation required.');
}

const db=mysql.createPool(process.env.EDEN_MYSQL_URL);

try{
  console.log(await runWebsiteProjectsMigration(db));
}finally{
  await db.end();
}
