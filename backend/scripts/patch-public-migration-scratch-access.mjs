import fs from 'node:fs';
import assert from 'node:assert/strict';

const file=new URL(
  './verify-and-migrate-public-profiles.mjs',
  import.meta.url
);

const original=fs.readFileSync(file,'utf8');
let source=original.replace(/\r\n/g,'\n');

function patch(before,after){
  if(source.includes(after))return;

  const count=source.split(before).length-1;

  assert.equal(count,1,
    'Unexpected source. No patch written: '+before.slice(0,80)
  );

  source=source.replace(before,after);
}

patch(
  'let scratchPool;',
  `let scratchPool;
let scratchAdmin;

const scratchAdminUrl=new URL(url.href);
scratchAdminUrl.username='root';
scratchAdminUrl.password=encodeURIComponent(
  process.env.QC_SCRATCH_MYSQL_PASSWORD??''
);
scratchAdminUrl.pathname='/';`
);

patch(
  `function runCLI(name,args,stdio){
  const result=spawnSync(
    executable(name),
    [...cliArgs,...args],`,
  `function runCLI(name,args,stdio,credentials=url){
  const selectedArgs=cliArgs.map(arg=>
    arg.startsWith('--user=')
      ?'--user='+decodeURIComponent(credentials.username)
      :arg
  );

  const result=spawnSync(
    executable(name),
    [...selectedArgs,...args],`
);

patch(
  'MYSQL_PWD:decodeURIComponent(url.password)',
  'MYSQL_PWD:decodeURIComponent(credentials.password)'
);

patch(
  `  await pool.query(
    'CREATE DATABASE '+quote(scratch)+`,
  `  scratchAdmin=mysql.createPool(scratchAdminUrl.href);

  const [[adminIdentity]]=await scratchAdmin.query(
    'SELECT CURRENT_USER() AS account'
  );

  console.log('Scratch administrator: '+adminIdentity.account);

  assert.match(scratch,/^eden_public_verify_[0-9]+_[a-f0-9]+$/);
  assert.notEqual(scratch,database);

  await scratchAdmin.query(
    'CREATE DATABASE '+quote(scratch)+`
);

patch(
  "],[input,'pipe','pipe']);",
  "],[input,'pipe','pipe'],scratchAdminUrl);"
);

patch(
  'const scratchUrl=new URL(url.href);',
  'const scratchUrl=new URL(scratchAdminUrl.href);'
);

patch(
  `  if(scratchPool)await scratchPool.end();
  await pool.end();`,
  `  if(scratchPool)await scratchPool.end();
  if(scratchAdmin)await scratchAdmin.end();
  await pool.end();`
);

patch(
  '  scratchPool=mysql.createPool(scratchUrl.href);',
  `  scratchPool=mysql.createPool(scratchUrl.href);

  const [[scratchIdentity]]=await scratchPool.query(
    'SELECT DATABASE() AS name'
  );

  assert.equal(scratchIdentity.name,scratch);
  assert.notEqual(scratchIdentity.name,database);

  console.log('PASS: Scratch connection isolated from eden');`
);

for(const required of [
  "database!=='eden'",
  'await snapshot(pool)',
  'await snapshot(scratchPool)',
  'await verifyForeignKeys(scratchPool)',
  'await testScratchConstraints(scratchPool)',
  'runContractorPublicProfilesMigration(pool)',
  'Local migration was not started.',
  'scratchAdmin.query(',
  'scratchAdminUrl'
]){
  assert.ok(source.includes(required),
    'Required safety check missing: '+required);
}

if(source!==original.replace(/\r\n/g,'\n')){
  fs.writeFileSync(
    file,
    original.includes('\r\n')
      ?source.replace(/\n/g,'\r\n')
      :source
  );
}

console.log('PASS: Scratch root access patch verified.');
console.log('PASS: Existing migration safety checks retained.');
console.log('PASS: Application credentials unchanged.');
console.log('No database operations performed by this patch.');