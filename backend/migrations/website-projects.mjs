import {readFile} from 'node:fs/promises';

const version='012_website_projects';

export const websiteProjectDefinitions=[
  ['website_project_categories',
    ['id','parent_id','slug','name','icon','image_key','image_mime','image_size','sort_order','created_at','updated_at']],
  ['website_projects',
    ['id','slug','title','category_id','description','published','sort_order','created_at','updated_at']],
  ['website_project_photos',
    ['id','project_id','title','description','storage_key','mime_type','size_bytes','sort_order','created_at']]
];

async function tableExists(c,table){
  const [[row]]=await c.execute(
    'SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',
    [table]
  );
  return Number(row.n)>0;
}

async function applied(c,name){
  if(!await tableExists(c,'schema_migrations'))return false;
  const [rows]=await c.execute('SELECT version FROM schema_migrations WHERE version=?',[name]);
  return rows.length===1;
}

export async function websiteProjectsReady(db){
  return applied(db,version);
}

async function verifySchema(c){
  for(const [table,names] of websiteProjectDefinitions){
    if(!await tableExists(c,table))throw Error('Missing table: '+table);
    const [columns]=await c.query('SHOW COLUMNS FROM '+table);
    for(const name of names){
      if(!columns.some(column=>column.Field===name))throw Error('Missing column: '+table+'.'+name);
    }
  }
}

export async function runWebsiteProjectsMigration(db){
  const c=await db.getConnection();
  let locked=false;
  try{
    const [[lock]]=await c.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':eden-migrations'),20) AS acquired");
    if(Number(lock.acquired)!==1)throw Error('Could not acquire migration lock.');
    locked=true;

    if(await applied(c,version)){
      await verifySchema(c);
      return {version,status:'skipped'};
    }

    const sql=await readFile(new URL('./012_website_projects.review.sql',import.meta.url),'utf8');
    for(const [table] of websiteProjectDefinitions){
      const start=sql.indexOf('CREATE TABLE IF NOT EXISTS '+table+' (');
      const ending=') ENGINE=InnoDB;';
      const end=sql.indexOf(ending,start);
      if(start<0||end<start)throw Error('Missing SQL definition: '+table);
      if(!await tableExists(c,table))await c.query(sql.slice(start,end+ending.length));
    }
    await verifySchema(c);

    for(const statement of sql.split(';').map(part=>part.replace(/^\s*--.*$/gm,'').trim())
      .filter(part=>part.startsWith('INSERT IGNORE INTO website_project_categories'))){
      await c.query(statement);
    }

    await c.execute('INSERT INTO schema_migrations (version) VALUES (?)',[version]);
    return {version,status:'applied'};
  }finally{
    try{
      if(locked)await c.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':eden-migrations'))");
    }finally{
      c.release();
    }
  }
}
