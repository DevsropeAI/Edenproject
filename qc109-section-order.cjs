const fs=require('node:fs');
const assert=require('node:assert/strict');

const page='qualitycopilotwebsite/app/[slug]/page.tsx';
const css='qualitycopilotwebsite/components/profile-sections-v4.css';
const contractor='lib/features/home/presentation/screens/contractor_public_profile.dart';
const customer='customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart';

const files=[page,css,contractor,customer];
const originals=new Map(files.map(f=>[f,fs.readFileSync(f,'utf8')]));
const changes=new Map();

function read(f){
  return originals.get(f).replace(/\r\n/g,'\n');
}

function moveBefore(s,start,end,target){
  const a=s.indexOf(start);
  const b=s.indexOf(end,a+start.length);
  assert(a>=0&&b>a,'Missing block: '+start);
  const block=s.slice(a,b);
  const rest=s.slice(0,a)+s.slice(b);
  const t=rest.indexOf(target);
  assert(t>=0,'Missing destination: '+target);
  return rest.slice(0,t)+block+rest.slice(t);
}

function verifyOrder(s,markers,label){
  let previous=-1;
  for(const marker of markers){
    const position=s.indexOf(marker);
    assert(position>previous&&position>=0,
      label+' incorrect order: '+marker);
    previous=position;
  }
  console.log('PASS order: '+label);
}

// WEBSITE: preserve all existing components.
// Move optional collections and materials after core sections.

let web=read(page);

const extraStart='      <ContractorListPreviews contractor={c}/>';
const businessStart='      <section id="business"';

const a=web.indexOf(extraStart);
const b=web.indexOf(businessStart,a);
assert(a>=0&&b>a);

const extras=web.slice(a,b);
web=web.slice(0,a)+web.slice(b);

const closing='\n    </div>\n\n    <aside className="cp-aside';
assert(web.includes(closing));

web=web.replace(closing,()=>'\n'+extras+closing);

// Match tab sequence to existing content sequence.

const materialTab="    ['materials', 'Materials', materials.length > 0],\n";
const businessTab="    ['business', 'Business', true],\n";

assert(web.includes(materialTab)&&web.includes(businessTab));

web=web.replace(materialTab,'');
web=web.replace(businessTab,'');

const serviceTab="    ['services', 'Services',";
assert(web.includes(serviceTab));

web=web.replace(serviceTab,()=>businessTab+serviceTab);

const ideaTab="    ['ideabooks', 'Ideabooks', c.ideabooks.length > 0],\n";
assert(web.includes(ideaTab));

web=web.replace(ideaTab,()=>ideaTab+materialTab);

verifyOrder(web,[
  '<ProfileSectionTabs sections={sections}/>',
  '<MainProfileVideo contractor={c}/>',
  'id="projects"',
  'id="about"',
  'id="business"',
  'id="services"',
  'id="areas"',
  'id="awards"',
  '<FindQualityPros',
  'id="reviews"',
  'id="ideabooks"',
  '<ContractorListPreviews contractor={c}/>',
  'id="materials"'
],'website');

changes.set(page,web);

// Remove conflicting visual ordering.
// DOM sequence becomes the single source of truth.
// No font, padding, color or size changes.

let styles=read(css);
const marker='/* QC109: profile follows DOM order */';

if(!styles.includes(marker)){
  styles+=`

${marker}
@media (max-width: 767px) {
  .cp.cp-profile > .cp-main > * {
    order: 0 !important;
  }
  .cp.cp-profile > .cp-main > .cp-section,
  .cp.cp-profile > .cp-main > #projects,
  .cp.cp-profile > .cp-main > #about,
  .cp.cp-profile > .cp-main > #services,
  .cp.cp-profile > .cp-main > #areas,
  .cp.cp-profile > .cp-main > #awards,
  .cp.cp-profile > .cp-main > #reviews,
  .cp.cp-profile > .cp-main > #list-categories,
  .cp.cp-profile > .cp-main > .qc-main-profile-video,
  .cp.cp-profile > .cp-main > .qc-find-pros {
    order: 0 !important;
  }
}
`;
}

changes.set(css,styles);

// Flutter: move whole existing widget blocks.
// Preserve their contents, callbacks and conditions.

function blockStart(s,marker){
  const i=s.indexOf(marker);
  assert(i>=0,'Missing widget '+marker);
  let start=s.lastIndexOf('\n',i)+1;
  const previousEnd=start-1;
  const previousStart=s.lastIndexOf('\n',previousEnd-1)+1;
  const previous=s.slice(previousStart,previousEnd).trim();

  if(previous.startsWith('if(')||previous.startsWith('if (')){
    start=previousStart;
  }
  return start;
}

function relocate(s,first,next,destination){
  const a=blockStart(s,first);
  const b=blockStart(s,next);
  assert(b>a,'Invalid widget boundaries');
  const block=s.slice(a,b);
  const rest=s.slice(0,a)+s.slice(b);
  const t=blockStart(rest,destination);
  return rest.slice(0,t)+block+rest.slice(t);
}

// Customer app: Projects before About Us.

let cust=read(customer);

const about="_section('about', '', [";
const projects="_section('projects', '', [";
const business="_section('business', 'Business Details', [";

if(cust.indexOf(about)<cust.indexOf(projects)){
  cust=relocate(cust,about,projects,business);
}

verifyOrder(cust,[
  projects,
  about,
  business,
  "_section('services', 'Services Provided'",
  "_section('areas', 'Areas Served'",
  'QcFindPros(',
  'QcProfileReviews('
],'customer app');

changes.set(customer,cust);

// Contractor app: keep projects first.
// Move materials and lists after reviews.

let cont=read(contractor);

const material="_section('materials',";
const list="_section('lists',";
const books="_section('ideabooks',";

if(cont.indexOf(material)<cont.indexOf(about)){
  cont=relocate(cont,material,about,books);
}

verifyOrder(cont,[
  projects,
  about,
  business,
  "_section('services', 'Services Provided'",
  "_section('areas', 'Areas Served'",
  'QcFindPros(',
  'QcProfileReviews(',
  material,
  list,
  books
],'contractor app');

changes.set(contractor,cont);

// Apply only after all order assertions pass.

for(const [f,s] of changes){
  fs.writeFileSync(f,s);
  console.log('UPDATED '+f);
}

console.log('Section ordering corrected.');
console.log('No backend, review or admin changes.');