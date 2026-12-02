// Only validated, request-description patches reach this helper. Lifecycle,
// payment totals, chat and work evidence are deliberately preserved.
export function applyAdminPatch(details,patch){
  const {property,...fields}=patch;
  return {...details,...fields,...(property?{property:{...details.property,...property},propertyOverrides:{...details.propertyOverrides,...property}}:{})};
}
export function finishAdminUpdate(details,status,apply=false){
  const update=details.adminUpdate;
  if(update?.status!=='pending')return details;
  const next=apply?applyAdminPatch(details,update.patch):details;
  return {...next,adminUpdate:{id:update.id,number:update.number,status,fields:Object.keys(update.patch),createdAt:update.createdAt,reviewedAt:new Date().toISOString()},
    adminUpdateHistory:[...(details.adminUpdateHistory??[]).slice(-19),{id:update.id,number:update.number,status,at:new Date().toISOString()}]};
}
