const fs=require('fs');
const assert=require('assert');
const cp=require('child_process');

const path='backend/server.mjs';
const source=fs.readFileSync(path,'utf8');

const lines=source.split(/\r?\n/);
const matches=lines.map((line,index)=>({
  line,index
})).filter(item=>
  item.line.trim().startsWith('const reviewInteraction=')
);

assert.equal(matches.length,1,'Expected exactly one review interaction route');

lines[matches[0].index]=
  "    const reviewInteraction=new RegExp('^/api/public-contractors/([a-z0-9-]{1,160})/reviews/([a-f0-9-]{36})/like$').exec(path);";

const updated=lines.join(source.includes('\r\n')?'\r\n':'\n');

fs.writeFileSync(path,updated);

const check=cp.spawnSync(
  process.execPath,
  ['--check',path],
  {encoding:'utf8'}
);

if(check.status!==0){
  fs.writeFileSync(path,source);
  throw Error(check.stderr||'Server syntax validation failed');
}

const pattern=new RegExp(
  '^/api/public-contractors/([a-z0-9-]{1,160})/reviews/([a-f0-9-]{36})/like$'
);

const id='12345678-1234-1234-1234-123456789abc';
const valid='/api/public-contractors/example-pro/reviews/'+id+'/like';

assert(pattern.test(valid));
assert(!pattern.test(valid+'/extra'));
assert(!pattern.test(valid.replace('example-pro','../admin')));
assert(!pattern.test(valid.replace(id,'invalid')));
assert(!pattern.test(valid.replace('/like','/delete')));

console.log('Server syntax and five route assertions passed.');