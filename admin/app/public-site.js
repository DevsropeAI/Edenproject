// Default to the public production website when no explicit override is set.
// Invalid overrides remain disabled rather than becoming unsafe links.
export function publicSiteUrl(){
  try{
    const site=new URL(process.env.QC_PUBLIC_WEBSITE_URL?.trim()||'https://qualitycopilot.ca');
    return ['http:','https:'].includes(site.protocol)&&!site.username&&!site.password?site.origin:'';
  }catch{
    return '';
  }
}
