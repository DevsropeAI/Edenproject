const fs = require('fs');
const staged = new Map();

function load(file) {
  return fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
}

function replace(source, oldText, newText, label) {
  if (!source.includes(oldText)) throw new Error('Missing anchor: '+label);
  return source.replace(oldText,newText);
}

const backend = 'backend/contractor-showcase.mjs';
let b = load(backend);
const start = b.indexOf('async function publicProfile(slug)');
if(start < 0) throw new Error('Missing publicProfile');
let publicPart = b.slice(start);
if(!/businessCategory\s*:/.test(publicPart)){
  const anchor = /businessName\s*:\s*row\.business_name\s*,/;
  if(!anchor.test(publicPart)) throw new Error('Missing public business name');
  publicPart = publicPart.replace(anchor,match=>match+"\n      businessCategory:row.business_category??'',");
}
staged.set(backend,b.slice(0,start)+publicPart);

const source = 'qualitycopilotwebsite/lib/contractor-source.ts';
let s = load(source);
if(!s.includes('businessCategory: string;')){
  s=replace(s,'  businessName: string;','  businessName: string;\n  businessCategory: string;','profile type');
  s=replace(s,"    businessName: text(raw.businessName) || 'Contractor',","    businessName: text(raw.businessName) || 'Contractor',\n    businessCategory: text(raw.businessCategory),",'profile parser');
}
staged.set(source,s);

const page = 'qualitycopilotwebsite/app/[slug]/page.tsx';
let p=load(page);
const about='      {c.about && <section id="about" className="cp-section"><h2 className="cp-mobile-only">About us</h2><ReadMore text={c.about} /></section>}';
if(p.includes(about)){
  p=p.replace(about+'\n','');
  p=replace(p,'      <ContractorListPreviews contractor={c}/>','      '+about.trim()+'\n\n      <ContractorListPreviews contractor={c}/>','about ordering');
}
p=p.replace('>About us</h2>','>About Us</h2>');
if(!p.includes('<dt>Business Category</dt>')){
  p=replace(p,'          <div><dt>Business Name</dt><dd>{c.businessName}</dd></div>','          <div><dt>Business Name</dt><dd>{c.businessName}</dd></div>\n          {c.businessCategory && <div><dt>Business Category</dt><dd>{c.businessCategory}</dd></div>}','business details');
}
if(!p.includes('profile-sections-v3.css')){
  p=replace(p,"import '@/components/profile-header-v2.css';","import '@/components/profile-header-v2.css';\nimport '@/components/profile-sections-v3.css';",'stylesheet');
}
staged.set(page,p);

for(const file of [
 'lib/features/home/presentation/screens/contractor_public_profile.dart',
 'customer_app/lib/features/home/presentation/screens/contractor_public_profile.dart'
]){
 let d=load(file);
 const sectionStart=d.indexOf('  Widget _section(String id, String title, List<Widget> children)');
 if(sectionStart<0) throw new Error('Missing section '+file);
 const sectionEnd=d.indexOf('\n  );',sectionStart)+5;
 if(sectionEnd<sectionStart) throw new Error('Missing section end');
 let section=d.slice(sectionStart,sectionEnd);
 section=section.replace(/EdgeInsets\.symmetric\(vertical: (20|28)\)/,'EdgeInsets.symmetric(vertical: 20)');
 section=section.replace('BorderSide(color: _line)','BorderSide(color: Color(0xFFF1F1F1), width: 12)');
 section=section.replace('fontSize: 20,','fontSize: 16,').replace('FontWeight.w700','FontWeight.w600').replace('letterSpacing: -.4,','letterSpacing: 0,');
 section=section.replace('const SizedBox(height: 14)','const SizedBox(height: 12)');
 d=d.slice(0,sectionStart)+section+d.slice(sectionEnd);
 const cardsStart=d.indexOf('  Widget _cards(');
 const cardsEnd=d.indexOf('\n  Widget ',cardsStart+10);
 if(cardsStart<0||cardsEnd<0)throw new Error('Missing cards '+file);
 let cards=d.slice(cardsStart,cardsEnd);
 cards=cards.replace('spacing: 10,','spacing: 16,').replace('(constraints.maxWidth - 10) / 2','(constraints.maxWidth - 16) / 2');
 cards=cards.replace('aspectRatio: 1.4,','aspectRatio: videos ? 1.6 : 1,');
 cards=cards.replace('BorderRadius.circular(12)','BorderRadius.circular(4)');
 cards=cards.replace('fontSize: 14,\n                      fontWeight: FontWeight.w700,','fontSize: 16,\n                      fontWeight: FontWeight.w600,');
 if(cards.includes('if (ideabooks)')&&!cards.includes('Photos\'')){
   cards=cards.replace('                  if (ideabooks)','                  if (!ideabooks && !videos)\n                    Text(\n                      \'${images.length} Photos\',\n                      style: const TextStyle(fontSize: 12, color: _muted),\n                    ),\n                  if (ideabooks)');
 }
 d=d.slice(0,cardsStart)+cards+d.slice(cardsEnd);
 staged.set(file,d);
}

for(const [file,content] of staged){
 fs.writeFileSync(file,content,'utf8');
 console.log('Updated '+file);
}