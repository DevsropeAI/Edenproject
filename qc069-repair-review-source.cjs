const fs=require('fs');
const assert=require('node:assert/strict');
const file='qc067-native-reviews.cjs';

let s=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');

const opening='const reviewSource=String.raw'+String.fromCharCode(96);
const start=s.indexOf(opening);
assert.ok(start>=0,'Review source opening not found');

const end=s.indexOf('\n'+String.fromCharCode(96)+';',start+opening.length);
assert.ok(end>start,'Review source ending not found');

const dart=s.slice(start+opening.length,end);

assert.ok(dart.includes('class QcProfileReviews'));
assert.ok(dart.includes('class _ReviewDialogState'));
assert.ok(dart.includes('Uri.encodeComponent(widget.slug)'));

s=s.slice(0,start)+
 'const reviewSource='+JSON.stringify(dart)+';'+
 s.slice(end+3);

fs.writeFileSync(file,s,'utf8');

console.log('Dart source safely encoded.');