// Explicit command: review migration 006 and verify a backup before running.
import mysql from 'mysql2/promise';
import {runAdminNotificationsMigration} from '../migrations/runner.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
if(!process.env.EDEN_MYSQL_URL)throw new Error('EDEN_MYSQL_URL is required.');
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runAdminNotificationsMigration(db));}finally{await db.end();}
