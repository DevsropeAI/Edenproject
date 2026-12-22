const reserved=new Set([
  'api','admin','login','logout','register','onboarding',
  'reset-password','profile','account','settings',
  'contractors','contractor','customer',
  'contractor-business','contractor-home','customer-home',
  'customer-overview','service-search','explore-services',
  'services','bookings','booking','properties','chat',
  'job-details','verification','notifications','saved-ideas',
  'home-post','request-service','quotations','content',
  'integration-demo','contractor-subservices',
  'service-images','assets','static','images','media',
  'favicon','robots','sitemap','index','manifest',
  'about','contact','privacy','terms','support',
  'public','portfolio','reviews','search','dashboard',
  // Top-level pages on the public website, which serves profiles at /<slug>.
  'apply','before-after','categories','franchise','join',
  'professionals','projects','signin','training','logo','ideas','saved','shop','pros',
  'project-photos','category-images',
  'undefined','null'
]);

export function contractorSlug(businessName,attempt=1){
  if(typeof businessName!=='string'){
    throw Error('Business name is required.');
  }

  if(!Number.isSafeInteger(attempt)||attempt<1){
    throw Error('Invalid slug attempt.');
  }

  let base=businessName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g,'')
    .toLowerCase()
    .replace(/&/g,' and ')
    .replace(/[^a-z0-9]+/g,'-')
    .replace(/^-+|-+$/g,'');

  if(!base)base='contractor-business';

  if(reserved.has(base)){
    const businessSlug=base+'-business';
    base=reserved.has(businessSlug)?base+'-profile':businessSlug;
  }

  const suffix=attempt===1?'':'-'+attempt;

  return base
    .slice(0,160-suffix.length)
    .replace(/-+$/g,'')+suffix;
}

export function validContractorSlug(value){
  return typeof value==='string'&&
    value.length<=160&&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)&&
    !reserved.has(value);
}
