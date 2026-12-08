export function mergeNotificationPage(previous, latest, limit) {
  if (!previous.items.length || !latest.items.some(item => item.id === previous.items[0].id)) {
    return {items:latest.items,hasMore:latest.hasMore};
  }
  const byId=new Map(previous.items.map(item=>[item.id,item]));
  for(const item of latest.items)byId.set(item.id,item);
  const merged=[...byId.values()].sort((a,b)=>b.id-a.id);
  return {items:merged.slice(0,limit),hasMore:previous.hasMore||merged.length>limit};
}
