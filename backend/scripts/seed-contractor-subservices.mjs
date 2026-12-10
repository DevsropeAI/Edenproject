// Illustrative contractor specialities only; no new customer services or prices.
import mysql from 'mysql2/promise';
process.loadEnvFile(new URL('../.env',import.meta.url));
const url=new URL(process.env.EDEN_MYSQL_URL);
if(!['localhost','127.0.0.1'].includes(url.hostname)||url.pathname!=='/eden')throw Error('This demonstration seed targets local eden only.');
const db=mysql.createPool(url.href);
const examples={
 'Snow Removal':['Driveway snow clearing','Walkway snow clearing','Entrance clearing'],
 'Lawn Mowing':['Front yard mowing','Backyard mowing','Lawn edging'],
 'House Cleaning':['Deep cleaning','Kitchen cleaning','Bathroom cleaning'],
 'Hardscaping':['Paver installation','Concrete repair','Retaining walls'],
 'Paver Installation':['Patio pavers','Walkway pavers','Driveway pavers'],
 'Driveway Construction':['Concrete driveway','Driveway repair','Driveway resurfacing'],
 'Landscaping':['Garden planting','Landscape maintenance','Garden beds'],
};
try{
 const created=[],skipped=[];
 for(const [title,names] of Object.entries(examples)){
  const [[service]]=await db.execute('SELECT id FROM services WHERE title=?',[title]);
  if(!service){skipped.push(title);continue;}
  for(const name of names){
   const [result]=await db.execute('INSERT INTO contractor_subservices (service_id,name,active) SELECT ?,?,1 WHERE NOT EXISTS (SELECT 1 FROM contractor_subservices WHERE service_id=? AND name=?)',[service.id,name,service.id,name]);
   if(result.affectedRows)created.push({service:title,name});
  }
 }
 console.log(JSON.stringify({illustrative:true,created,skipped},null,2));
}finally{await db.end();}
