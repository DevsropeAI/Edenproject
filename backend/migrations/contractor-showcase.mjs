import {readFile} from 'node:fs/promises';

const version='011_contractor_showcase';

export const showcaseDefinitions=[
  ['contractor_showcase_profiles',
    ['contractor_id','business_name','business_category','about','phone',
     'website_url','business_address','facebook_url','instagram_url',
     'x_url','other_social_links','version','created_at','updated_at']],
  ['contractor_showcase_services',
    ['id','contractor_id','name','sort_order','created_at']],
  ['contractor_showcase_areas',
    ['id','contractor_id','name','sort_order','created_at']],
  ['contractor_showcase_projects',
    ['id','contractor_id','name','sort_order','created_at','updated_at']],
  ['contractor_showcase_videos',
    ['id','contractor_id','title','video_url','sort_order','created_at']],
  ['contractor_showcase_credentials',
    ['id','contractor_id','name','sort_order','created_at']],
  ['contractor_showcase_ideabooks',
    ['id','contractor_id','name','sort_order','created_at']],
  ['contractor_showcase_media',
    ['id','contractor_id','owner_type','owner_id','media_type',
     'storage_key','mime_type','size_bytes','sort_order','created_at']],
  ['contractor_showcase_followers',
    ['contractor_id','follower_id','created_at']]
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
  const [rows]=await c.execute(
    'SELECT version FROM schema_migrations WHERE version=?',
    [name]
  );
  return rows.length===1;
}

export async function contractorShowcaseReady(db){
  return applied(db,version);
}

async function verifySchema(c){
  for(const [table,names] of showcaseDefinitions){
    if(!await tableExists(c,table)){
      throw Error('Missing table: '+table);
    }

    const [columns]=await c.query('SHOW COLUMNS FROM '+table);
    for(const name of names){
      if(!columns.some(column=>column.Field===name)){
        throw Error('Missing column: '+table+'.'+name);
      }
    }
  }

  const [keys]=await c.query(
    'SHOW INDEX FROM contractor_showcase_media'
  );
  if(!keys.some(row=>
    row.Key_name==='uq_showcase_storage_key'&&
    Number(row.Non_unique)===0
  )){
    throw Error('Invalid unique index: contractor_showcase_media.uq_showcase_storage_key');
  }
}

export async function runContractorShowcaseMigration(db){
  const c=await db.getConnection();
  let locked=false;

  try{
    const [[lock]]=await c.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(), ':eden-migrations'),20) AS acquired"
    );

    if(Number(lock.acquired)!==1){
      throw Error('Could not acquire migration lock.');
    }

    locked=true;

    if(!await applied(c,'010_contractor_public_profiles')){
      throw Error('Migration 010 must be applied first.');
    }

    if(await applied(c,version)){
      await verifySchema(c);
      return {version,status:'skipped'};
    }

    const sql=await readFile(
      new URL('./011_contractor_showcase.review.sql',import.meta.url),
      'utf8'
    );

    for(const [table] of showcaseDefinitions){
      const start=sql.indexOf('CREATE TABLE IF NOT EXISTS '+table+' (');
      const ending=') ENGINE=InnoDB;';
      const end=sql.indexOf(ending,start);

      if(start<0||end<start){
        throw Error('Missing SQL definition: '+table);
      }

      if(!await tableExists(c,table)){
        await c.query(sql.slice(start,end+ending.length));
      }
    }

    await verifySchema(c);

    await c.execute(
      'INSERT INTO schema_migrations (version) VALUES (?)',
      [version]
    );

    return {version,status:'applied'};

  }finally{
    try{
      if(locked){
        await c.query(
          "SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':eden-migrations'))"
        );
      }
    }finally{
      c.release();
    }
  }
}

// Importing this module does not execute any migration.
