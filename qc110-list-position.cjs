const fs=require('fs');
const assert=require('assert/strict');

const web='qualitycopilotwebsite/app/[slug]/page.tsx';
const root='lib/features/home/presentation/screens/contractor_public_profile.dart';
const customer='customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart';

const changes=new Map();

function read(f){
  return fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
}

function replace(s,a,b){
  assert.equal(s.split(a).length-1,1,'Missing or duplicate anchor: '+a);
  return s.replace(a,()=>b);
}

// Website: List Categories immediately after About Us.
let w=read(web);
const list='      <ContractorListPreviews contractor={c}/>\n';
const business='      <section id="business" className="cp-section">';

w=replace(w,list,'');
w=replace(w,business,list+'\n'+business);
changes.set(web,w);

// Contractor app: restore material visibility condition.
let r=read(root);

const condition="                      if (materials.isNotEmpty ||\n                          p['materialsUnavailable'] == true)\n";

r=replace(r,condition,'');

const material="                        _section('materials', '${materials.length} Materials', [";

r=replace(r,material,condition+material);

// Move existing List Categories after About Us.
const listBlock="                      if (lists.isNotEmpty)\n                        _section('lists', 'Lists', [_collectionTabs(lists)]),\n";

const businessBlock="                      _section('business', 'Business Details', [";

r=replace(r,listBlock,'');
r=replace(r,businessBlock,listBlock+businessBlock);

changes.set(root,r);

// Customer app: move existing Ideas section.
// Preserve all existing widgets and callbacks.
let c=read(customer);

const ideaMarker="_section('ideas', 'Ideas', [";
const idea=c.indexOf(ideaMarker);
assert(idea>=0,'Customer Ideas section missing');

let start=c.lastIndexOf('\n',idea)+1;
const previousStart=c.lastIndexOf('\n',start-2)+1;
const previous=c.slice(previousStart,start).trim();

assert(previous.startsWith('if ('),'Ideas condition requires inspection');
start=previousStart;

const end=c.indexOf('\n                      if (books.isNotEmpty)',idea);
assert(end>start,'Ideas end requires inspection');

const ideas=c.slice(start,end+1);

c=c.slice(0,start)+c.slice(end+1);
c=replace(c,businessBlock,ideas+businessBlock);

changes.set(customer,c);

// Verify requested sequence before writing.
function verify(s,markers,label){
  let last=-1;
  for(const marker of markers){
    const i=s.indexOf(marker);
    assert(i>last,label+': incorrect position '+marker);
    last=i;
  }
  console.log('PASS '+label);
}

verify(w,[
  '<MainProfileVideo contractor={c}/>',
  'id="projects"',
  'id="about"',
  '<ContractorListPreviews contractor={c}/>',
  'id="business"',
  'id="services"',
  'id="areas"',
  'id="awards"',
  '<FindQualityPros',
  'id="reviews"'
],'Website');

for(const [s,marker,label] of [
  [r,"_section('lists',",'Contractor app'],
  [c,ideaMarker,'Customer app']
]){
  verify(s,[
    '_qcHighlight(),',
    "_section('projects',",
    "_section('about',",
    marker,
    "_section('business',",
    "_section('services',",
    "_section('areas',",
    'QcFindPros(',
    'QcProfileReviews('
  ],label);
}

for(const [f,s] of changes){
  fs.writeFileSync(f,s);
  console.log('UPDATED '+f);
}