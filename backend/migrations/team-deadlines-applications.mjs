import {readFile} from 'node:fs/promises';

export const version='017_team_deadlines_applications';

export function validateApplicationsSql(sql){
  const statements=sql.split(';')
    .map(s=>s.trim())
    .filter(Boolean);

  if(
    statements.length!==1||
    !/^CREATE TABLE IF NOT EXISTS subcontractor_applications\s*\(/i.test(statements[0])||
    !/\)\s*ENGINE=InnoDB$/i.test(statements[0])||
    /\b(?:DROP|TRUNCATE|ALTER|RENAME|REPLACE)\b/i.test(statements[0])||
    /\bAS\s+SELECT\b/i.test(statements[0])
  ){
    throw Error('Unsafe subcontractor applications migration.');
  }

  return statements[0];
}

export async function runTeamDeadlinesApplicationsMigration(
  db,
  {connection}={}
){
  if(!connection){
    throw Error('Run through the reviewed startup migration system.');
  }

  const c=connection;

  const [versions]=await c.execute(
    "SELECT version FROM schema_migrations WHERE version='015_team_workspace'"
  );

  if(versions.length!==1){
    throw Error('Team workspace migration 015 is required.');
  }

  let [columns]=await c.query('SHOW COLUMNS FROM team_tasks');

  if(!columns.some(col=>col.Field==='due_date')){
    await c.query(
      'ALTER TABLE team_tasks ADD COLUMN due_date DATE NULL'
    );

    [columns]=await c.query('SHOW COLUMNS FROM team_tasks');
  }

  const due=columns.find(col=>col.Field==='due_date');

  if(!due||String(due.Type).toLowerCase()!=='date'||due.Null!=='YES'){
    throw Error('Unexpected team task due-date schema.');
  }

  const sql=await readFile(
    new URL('./017_team_deadlines_applications.review.sql',import.meta.url),
    'utf8'
  );

  await c.query(validateApplicationsSql(sql));

  const [appColumns]=await c.query(
    'SHOW COLUMNS FROM subcontractor_applications'
  );

  for(const field of [
    'id','request_key','name','email','phone',
    'services','status','created_at_ms','updated_at_ms'
  ]){
    if(!appColumns.some(col=>col.Field===field)){
      throw Error('Incomplete application schema: '+field);
    }
  }

  const [indexes]=await c.query(
    'SHOW INDEX FROM subcontractor_applications'
  );

  if(!indexes.some(index=>
    index.Column_name==='request_key'&&Number(index.Non_unique)===0
  )){
    throw Error('Missing application duplicate protection.');
  }

  await c.execute(
    'INSERT IGNORE INTO schema_migrations (version) VALUES (?)',
    [version]
  );

  return {version,status:'ready'};
}