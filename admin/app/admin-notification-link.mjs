const sections=new Set(['Orders','ServiceRequests','OneTimeJobs','LongTermJobs','Verification','Support','Payments','Map']);
export function adminNotificationLink(item){
  if(['Messages','Reviews'].includes(item.section)){
    return '/?section='+item.section+'#record-'+encodeURIComponent(item.targetId);
  }
  if(item.title?.startsWith('Quotation '))return '/?'+new URLSearchParams({section:'Quotations',search:'#'+item.targetId})+'#quotation-'+encodeURIComponent(item.targetId);
  if(['OneTimeJobs','LongTermJobs'].includes(item.section))item={...item,section:'ServiceRequests'};
  if(!sections.has(item.section))return '/';
  if(item.section==='Map')return '/?section=Map';
  const request=['ServiceRequests','OneTimeJobs','LongTermJobs'].includes(item.section);
  const search=['Orders','ServiceRequests','OneTimeJobs','LongTermJobs'].includes(item.section)?'#'+item.targetId:'';
  return '/?'+new URLSearchParams({section:item.section,...(search?{search}:{})})+'#'+(request?'request-':'record-')+encodeURIComponent(item.targetId);
}
