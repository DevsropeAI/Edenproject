import mysql from 'mysql2/promise';
import {
  runContractorPublicProfilesMigration
} from '../migrations/contractor-public-profiles.mjs';

if(!process.argv.includes('--approved-local-010')){
  throw Error('Migration requires explicit local approval.');
}

process.loadEnvFile(new URL('../.env',import.meta.url));

const url=new URL(process.env.EDEN_MYSQL_URL);

if(url.protocol!=='mysql:'||
   !['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
  throw Error('Remote database migration refused.');
}

const database=decodeURIComponent(url.pathname.slice(1));

if(!database||
   !process.argv.includes('--database='+database)){
  throw Error('Explicit database confirmation required.');
}

const db=mysql.createPool(process.env.EDEN_MYSQL_URL);

try{
  console.log(await runContractorPublicProfilesMigration(db));
}finally{
  await db.end();
}