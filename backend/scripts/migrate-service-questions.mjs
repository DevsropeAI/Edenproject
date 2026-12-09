import mysql from 'mysql2/promise';
import {runServiceQuestionsMigration} from '../migrations/runner.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
if(!process.env.EDEN_MYSQL_URL)throw new Error('Database URL required.');
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runServiceQuestionsMigration(db));}finally{await db.end();}
