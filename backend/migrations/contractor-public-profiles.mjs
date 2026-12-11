import {readFile} from 'node:fs/promises';

const version='010_contractor_public_profiles';

const definitions=[
  ['contractor_public_profiles',
    ['contractor_id','slug','published','show_phone',
     'show_address','version','created_at','updated_at']],
  ['contractor_portfolio_categories',
    ['id','contractor_id','name','sort_order','created_at']],
  ['contractor_projects',
    ['id','contractor_id','category_id','name','description',
     'sort_order','published','created_at','updated_at']],
  ['contractor_portfolio_media',
    ['id','contractor_id','project_id','purpose','media_type',
     'storage_key','mime_type','size_bytes','caption',
     'sort_order','is_cover','created_at']],
  ['contractor_credentials',
    ['id','contractor_id','kind','title','issuer','description',
     'issued_date','public_link','sort_order','created_at']]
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

export async function contractorPublicProfilesReady(db){
  return applied(db,version);
}

async function verifyUnique(c,table,key,expected){
  const [rows]=await c.query('SHOW INDEX FROM '+table);
  const columns=rows.filter(row=>
    row.Key_name===key&&Number(row.Non_unique)===0
  ).sort((a,b)=>a.Seq_in_index-b.Seq_in_index)
   .map(row=>row.Column_name);

  if(JSON.stringify(columns)!==JSON.stringify(expected)){
    throw Error('Invalid unique index: '+table+'.'+key);
  }
}

async function verifySchema(c){
  for(const [table,names] of definitions){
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

  await verifyUnique(c,'contractor_public_profiles',
    'PRIMARY',['contractor_id']);

  await verifyUnique(c,'contractor_public_profiles',
    'uq_contractor_public_slug',['slug']);

  await verifyUnique(c,'contractor_portfolio_categories',
    'uq_portfolio_category',['contractor_id','name']);

  await verifyUnique(c,'contractor_portfolio_categories',
    'uq_category_owner',['contractor_id','id']);

  await verifyUnique(c,'contractor_projects',
    'uq_project_owner',['contractor_id','id']);

  await verifyUnique(c,'contractor_portfolio_media',
    'uq_portfolio_storage_key',['storage_key']);
}

export async function runContractorPublicProfilesMigration(db){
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

    if(!await applied(c,'009_contractor_onboarding')){
      throw Error('Migration 009 must be applied first.');
    }

    if(await applied(c,version)){
      await verifySchema(c);
      return {version,status:'skipped'};
    }

    const sql=await readFile(
      new URL('./010_contractor_public_profiles.review.sql',
      import.meta.url),'utf8'
    );

    for(const [table] of definitions){
      const start=sql.indexOf(
        'CREATE TABLE IF NOT EXISTS '+table+' ('
      );
      const ending=') ENGINE=InnoDB;';
      const end=sql.indexOf(ending,start);

      if(start<0||end<start){
        throw Error('Missing SQL definition: '+table);
      }

      const statement=sql.slice(start,end+ending.length);

      if(!await tableExists(c,table)){
        await c.query(statement);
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