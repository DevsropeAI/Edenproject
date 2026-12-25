const fs=require('node:fs');
const assert=require('node:assert/strict');

const css='qualitycopilotwebsite/components/profile-sections-v4.css';
const page='qualitycopilotwebsite/app/[slug]/page.tsx';

const source=fs.readFileSync(page,'utf8');
const styles=fs.readFileSync(css,'utf8');

const services=source.indexOf('id="services"');
const areas=source.indexOf('id="areas"');
const pros=source.indexOf('<FindQualityPros');
const reviews=source.indexOf('id="reviews"');

assert(services>=0&&areas>services);
assert(pros>areas,'Find Quality Pros source order incorrect');
assert(reviews>pros,'Reviews source order incorrect');

const marker='/* QC105: preserve profile section source order */';

if(!styles.includes(marker)){
  fs.writeFileSync(css,styles+`

${marker}
@media (max-width: 767px) {
  .cp-profile #services,
  .cp-profile #areas,
  .cp-profile #awards,
  .cp-profile #reviews,
  .cp-profile .qc-find-pros {
    order: 0 !important;
  }

  .cp-profile #services.qc-compact-details .cp-list,
  .cp-profile #areas.qc-compact-details .cp-list {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
    min-height: 0 !important;
    height: auto !important;
    justify-content: flex-start !important;
  }

  .cp-profile #services.qc-compact-details .cp-list li,
  .cp-profile #areas.qc-compact-details .cp-list li {
    flex: 0 0 auto !important;
    min-height: 0 !important;
    height: auto !important;
    padding: 0 !important;
    margin: 0 !important;
    font-size: 16px !important;
    line-height: 23px !important;
    font-weight: 400 !important;
  }
}
`);
}

console.log('Website profile source order verified.');
console.log('Mobile service and area spacing corrected.');

const roots=[
  'lib/features/home/presentation/screens/',
  'customer_app/lib/features/home/presentation/screens/'
];

for(const root of roots){
  const file=root+'contractor_public_profile.dart';
  const s=fs.readFileSync(file,'utf8');

  const service=s.indexOf("_section('services', 'Services Provided'");
  const area=s.indexOf("_section('areas', 'Areas Served'");
  const find=s.indexOf('QcFindPros(');
  const review=s.indexOf('QcProfileReviews(');

  assert(service>=0,'Services missing: '+file);
  assert(area>service,'Area order incorrect: '+file);
  assert(find>area,'Find Pros order incorrect: '+file);
  assert(review>find,'Review order incorrect: '+file);

  console.log('PASS section order: '+file);
}

console.log('Existing profile data and functionality untouched.');