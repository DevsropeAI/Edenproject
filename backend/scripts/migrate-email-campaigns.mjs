import mysql from 'mysql2/promise';
import {runEmailCampaignsMigration} from '../migrations/email-campaigns.mjs';
if(!process.argv.includes('--approved-local-014'))throw Error('Review migration 014 and pass --approved-local-014.');
process.loadEnvFile(new URL('../.env',import.meta.url));
const url=new URL(process.env.EDEN_MYSQL_URL),database=decodeURIComponent(url.pathname.slice(1));
if(url.protocol!=='mysql:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Remote database migration refused.');
if(!database||!process.argv.includes('--database='+database))throw Error('Confirm the database using --database=<name>.');
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runEmailCampaignsMigration(db));}finally{await db.end();}
