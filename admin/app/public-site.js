// Base URL of the public website (QC_PUBLIC_WEBSITE_URL), or '' when unset/invalid.
export function publicSiteUrl(){
  try{
    const site=new URL(process.env.QC_PUBLIC_WEBSITE_URL?.trim()||'');
    return ['http:','https:'].includes(site.protocol)&&!site.username&&!site.password?site.origin:'';
  }catch{
    return '';
  }
}
