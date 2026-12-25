const fs=require('fs');
const assert=require('node:assert/strict');
const file='qc062-native-messaging.cjs';

let s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

const start=s.indexOf('results=replace(');
const end=s.indexOf('// Extract the existing customer carousel card',start);

assert.ok(start>=0 && end>start);
assert.ok(s.slice(start,end).includes('contact: true'));

// This temporary replacement is unnecessary because the entire
// contractor card is replaced later in the same staged operation.
s=s.slice(0,start)+s.slice(end);

// Make the remaining exact replacements whitespace tolerant.
const old=`function replace(s,a,b){
 assert.equal(s.split(a).length,2,'Missing or duplicate anchor: '+a);
 return s.replace(a,b);
}`;

const updated=String.raw`function replace(s,a,b){
 if(s.split(a).length===2)return s.replace(a,b);

 const escaped=a.trim().split(/\s+/)
   .map(part=>part.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'))
   .join('\\s*');

 const pattern=new RegExp(escaped,'g');
 const matches=[...s.matchAll(pattern)];
 assert.equal(matches.length,1,'Missing or duplicate anchor: '+a);

 return s.replace(pattern,()=>b);
}`;

assert.equal(s.split(old).length,2);
s=s.replace(old,()=>updated);

fs.writeFileSync(file,s,'utf8');
console.log('QC062 formatting-sensitive anchors repaired.');