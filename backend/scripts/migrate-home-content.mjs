import mysql from 'mysql2/promise';
import {runHomeContentMigration} from '../migrations/runner.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runHomeContentMigration(db));}finally{await db.end();}
