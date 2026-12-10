import mysql from 'mysql2/promise';
import {runContractorOnboardingMigration} from '../migrations/runner.mjs';
process.loadEnvFile(new URL('../.env',import.meta.url));
const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
try{console.log(await runContractorOnboardingMigration(db));}finally{await db.end();}
