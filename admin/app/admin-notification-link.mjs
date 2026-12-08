const sections=new Set(['Orders','OneTimeJobs','LongTermJobs','Verification','Support','Payments','Map']);
export function adminNotificationLink(item){
  if(!sections.has(item.section))return '/';
  if(item.section==='Map')return '/?section=Map';
  const request=['OneTimeJobs','LongTermJobs'].includes(item.section);
  const search=['Orders','OneTimeJobs','LongTermJobs'].includes(item.section)?'#'+item.targetId:'';
  return '/?'+new URLSearchParams({section:item.section,...(search?{search}:{})})+'#'+(request?'request-':'record-')+encodeURIComponent(item.targetId);
}
