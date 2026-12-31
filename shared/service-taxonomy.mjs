// Shared by imports and public navigation. IDs/URLs remain owned by the catalogue.
export const normalizeService=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases={
  'general contractor':'general contractors','gerernal contractor':'general contractors',
  'landscaping':'landscape contractors',
  'landscape architects landscape':'landscape architects landscape designers',
};
export const serviceKey=value=>{const k=normalizeService(value).replace(/\band\b/g,'').replace(/\s+/g,' ').trim().replace(/ services?$/,'');return aliases[k]??k;};
export function canonicalServices(services){
  const groups=new Map();
  for(const s of services){const key=serviceKey(s.title);const current=groups.get(key);if(!current||normalizeService(s.title)===key)groups.set(key,s);}
  return [...groups.values()];
}
export function projectServiceTitles(project,{supplier=false,junk=false}={}){
  if(supplier)return ['Building Supplies','Garden & Landscape Supplies'];
  if(junk)return ['Junk Removal'];
  const name=normalizeService(project.name),out=[];
  const add=(test,title)=>{if(test.test(name))out.push(title);};
  // Design alone never implies construction. Removal never implies installation.
  if(/\b(removal|cleanout|disposal|debris|pickup)\b/.test(name)&&!/snow/.test(name))return ['Junk Removal'];
  add(/snow/,'Snow Removal');
  add(/(?:kitchen|bathroom).*design|design.*(?:kitchen|bathroom)/,'Kitchen & Bath Designers');
  add(/(?:kitchen|bathroom).*(?:remodel|renovat)|walk in shower/,'Kitchen & Bath Remodelers');
  add(/cabinet/,'Cabinets & Cabinetry');add(/countertop/,'Countertop');
  add(/flooring/,'Flooring Contractors');add(/staircase/,'Staircases & Railings');
  add(/tile|walk in shower/,'Tile & Stone');
  add(/complete home|basement finishing|living room renovation|home office renovation|project management|home additions|home exten[s]?tions/,'General Contractors');
  add(/new home construction|custom homes|home additions|home exten[s]?tions/,'Home Builders');
  add(/^(?!.*3d).*landscap/,'Landscape Contractors');
  add(/3d.*(?:landscap|garden|pool)/,'Landscape Architects & Landscape Designers');
  add(/hedge|bush trimming|lawn|sod|artificial grass/,'Gardeners, Lawn Care & Sprinklers');
  add(/driveway|asphalt/,'Driveways & Paving');
  add(/interlock|paver|flagstone|natural stone|retaining wall|concrete|walkway|stone steps/,'Stone, Pavers & Concrete');
  add(/^(?!.*3d).*(?:patio|deck|gazebo|outdoor living|outdoor kitchen)/,'Decks, Patios & Outdoor Enclosures');
  add(/fence/,'Fencing & Gate Sales & Construction');add(/fireplace|fire pit|firepit/,'Fireplace Sales & Installation');
  // Exact existing service tags are evidence; broad keywords are not.
  return [...new Set(out)];
}
export function projectMatchesService(project,service,context={}){
  const key=serviceKey(service.title);
  return [...projectServiceTitles(project,context),...(project.tags??[])].some(title=>serviceKey(title)===key);
}
