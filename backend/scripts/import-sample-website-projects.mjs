// Imports the website's original sample projects (and pictures for categories
// that have none) into the admin "Website projects" tables. Safe to rerun:
// projects whose web address already exists are skipped, and category
// pictures uploaded in the admin are never replaced.
// node backend/scripts/import-sample-website-projects.mjs --approved-local --database=<name>
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import {createWebsiteProjects} from '../website-project-catalog.mjs';

if(!process.argv.includes('--approved-local'))throw Error('Import requires explicit local approval.');
process.loadEnvFile(new URL('../.env',import.meta.url));
const url=new URL(process.env.EDEN_MYSQL_URL);
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Remote database refused.');
const database=decodeURIComponent(url.pathname.slice(1));
if(!process.argv.includes('--database='+database))throw Error('Explicit database confirmation required.');

const images=new URL('../../qualitycopilotwebsite/public/images/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name+'.webp',images)).toString('base64');
const label=name=>name.replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());

const description='An illustrative concept exploring thoughtful materials, natural light and functional design.';
const projects=[
  ['modern-family-home','Modern Family Home','exteriors',['modern-home','living','bedroom','dining','kitchen','garden']],
  ['organic-modern-kitchen','Organic Modern Kitchen','kitchens',['kitchen','dining','kitchen-after']],
  ['garden-retreat','Garden Retreat','outdoor',['garden','hero']],
  ['spa-inspired-bathroom','Spa-Inspired Bathroom','bathrooms',['bathroom']],
  ['a-calm-bedroom','A Calm Bedroom','bedrooms',['bedroom','interior']],
  ['warm-living-space','Warm Living Space','living-rooms',['living','dining','interior']],
  ['kitchen-transformation','Kitchen Transformation','renovation',['kitchen-after','kitchen-before','kitchen']],
  ['natural-dining-room','Natural Dining Room','interiors',['dining','interior']]
];
const categoryImages={
  interior:'interior',landscape:'garden',residential:'modern-home',renovation:'kitchen-after',
  kitchens:'kitchen',bathrooms:'bathroom','living-rooms':'living',bedrooms:'bedroom',
  interiors:'dining',outdoor:'garden',exteriors:'modern-home'
};

const db=mysql.createPool(process.env.EDEN_MYSQL_URL);
const service=createWebsiteProjects({db,enabled:true});
try{
  const [categories]=await db.query('SELECT * FROM website_project_categories');
  const bySlug=new Map(categories.map(row=>[row.slug,row]));
  for(const [slug,image] of Object.entries(categoryImages)){
    const row=bySlug.get(slug);
    if(!row||row.image_key)continue;
    await service.updateCategory(row.id,{name:row.name,icon:row.icon,parentId:row.parent_id,image:read(image)});
    console.log('category picture added:',row.name);
  }
  for(const [slug,title,category,photos] of projects){
    const [[existing]]=await db.query('SELECT id FROM website_projects WHERE slug=?',[slug]);
    if(existing){console.log('skipped (exists):',title);continue;}
    const target=bySlug.get(category);
    if(!target){console.log('skipped (no category '+category+'):',title);continue;}
    const {id}=await service.createProject({title,categoryId:target.id,description,published:true});
    for(const photo of photos){
      await service.addPhoto(id,{data:read(photo),title:label(photo),description:'Design concept'});
    }
    console.log('project imported:',title,'('+photos.length+' pictures)');
  }
}finally{
  await db.end();
}
