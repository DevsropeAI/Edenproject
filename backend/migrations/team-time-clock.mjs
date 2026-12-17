import {readFile} from 'node:fs/promises';

export const version='016_team_time_clock';

const requiredColumns=[
  'id',
  'user_id',
  'project_id',
  'task_id',
  'subject',
  'project_title',
  'task_title',
  'work_date',
  'time_zone',
  'status',
  'elapsed_ms',
  'started_at_ms',
  'running_since_ms',
  'stopped_at_ms',
  'created_at_ms',
  'updated_at_ms',
  'approved_at_ms',
  'open_user_id'
];

export function validateTeamTimeClockSql(sql){
  const statements=sql.split(';')
    .map(s=>s.trim())
    .filter(Boolean);

  if(
    statements.length!==1||
    !/^CREATE TABLE IF NOT EXISTS team_time_entries\s*\(/i.test(
      statements[0]
    )||
    /\b(?:DROP|TRUNCATE|ALTER|RENAME|REPLACE)\b/i.test(
      statements[0]
    )||
    /\bAS\s+SELECT\b/i.test(statements[0])
  ){
    throw Error('Unsafe internal time-clock migration.');
  }

  return statements[0];
}

export async function runTeamTimeClockMigration(
  db,
  {connection}={}
){
  // Require the existing backup-protected startup migration runner.
  if(!connection){
    throw Error(
      'Run this migration through the reviewed startup migration system.'
    );
  }

  const c=connection;

  const [dependencies]=await c.execute(`
    SELECT version FROM schema_migrations
    WHERE version='015_team_workspace'
  `);

  if(dependencies.length!==1){
    throw Error('Team workspace migration 015 is required.');
  }

  const sql=await readFile(
    new URL('./016_team_time_clock.review.sql',import.meta.url),
    'utf8'
  );

  const statement=validateTeamTimeClockSql(sql);

  await c.query(statement);

  const [columns]=await c.query(
    'SHOW COLUMNS FROM team_time_entries'
  );

  for(const field of requiredColumns){
    if(!columns.some(column=>column.Field===field)){
      throw Error('Incomplete team time-clock schema: '+field);
    }
  }

  const generated=columns.find(
    column=>column.Field==='open_user_id'
  );

  if(!String(generated?.Extra||'').includes('GENERATED')){
    throw Error('Missing generated open-timer constraint.');
  }

  const [indexes]=await c.query(
    'SHOW INDEX FROM team_time_entries'
  );

  if(!indexes.some(index=>
    index.Column_name==='open_user_id'&&
    Number(index.Non_unique)===0
  )){
    throw Error('Missing unique open-timer constraint.');
  }

  // Record the migration only after schema verification.
  await c.execute(
    'INSERT IGNORE INTO schema_migrations (version) VALUES (?)',
    [version]
  );

  return {version,status:'ready'};
}