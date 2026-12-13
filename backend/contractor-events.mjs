import {randomUUID} from 'node:crypto';
// Stored with the booking in the same transaction as its change.
export function appendContractorEvent(details,{contractorId,category,title,message,id,createdAt,entityId}){
  if(!contractorId)return;
  const event={...(entityId?{entityId}:{}),id:id??'workflow:'+randomUUID(),contractorId,category,title,message,createdAt:createdAt??new Date().toISOString()};
  details.contractorEvents=[...(details.contractorEvents??[]).filter(item=>item.id!==event.id),event].slice(-500);
}
