import mysql from 'mysql2/promise';
import {runTimeClockMigration} from '../migrations/contractor-time-clock.mjs';
if(!process.argv.includes('--approved-local-013'))throw Error('Review migration 013 and pass --approved-local-013.');
process.loadEnvFile(new URL('../.env',import.meta.url));
const url=new URL(process.env.EDEN_MYSQL_URL);
const database=decodeURIComponent(url.pathname.slice(1));
if(url.protocol!=='mysql:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Remote database migration refused.');
if(!database||!process.argv.includes('--database='+database))throw Error('Confirm the database with --database=<name>.');
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runTimeClockMigration(db));}finally{await db.end();}
