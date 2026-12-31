import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

// Read-only parser for INSERT VALUES emitted by mysqldump. Never executes SQL.
export function dumpTable(sql,table){
  if(!/^[a-z_]+$/.test(table))throw Error('Invalid table name.');
  const create=sql.match(new RegExp('CREATE TABLE `'+table+'` \\(([\\s\\S]*?)\\) ENGINE='));
  if(!create)return [];
  const columns=[...create[1].matchAll(/^  `([^`]+)`/gm)].map(m=>m[1]);
  const marker='INSERT INTO `'+table+'` VALUES ';
  const records=[];let position=0;
  while((position=sql.indexOf(marker,position))>=0){
    let i=position+marker.length;
    const skip=()=>{while(/\s/.test(sql[i]??'')&&i<sql.length)i++;};
    while(true){
      skip();if(sql[i]!== '(')throw Error('Unsupported INSERT format for '+table);
      const start=i++;const values=[];
      while(true){
        skip();let value='';
        if(sql[i]==="'"){
          i++;let closed=false;
          while(i<sql.length){
            const c=sql[i++];
            if(c==='\\'){const c=sql[i++];value+=({'0':'\0',b:'\b',n:'\n',r:'\r',t:'\t',Z:'\x1a'}[c]??c);}
            else if(c==="'"){if(sql[i]==="'"){value+="'";i++;}else{closed=true;break;}}
            else value+=c;
          }
          if(!closed)throw Error('Unclosed SQL string.');
        }else{
          const begin=i;while(i<sql.length&&![')',','].includes(sql[i]))i++;
          const literal=sql.slice(begin,i).trim();
          if(literal==='NULL')value=null;
          else if(/^-?\d+(?:\.\d+)?$/.test(literal))value=Number(literal);
          else throw Error('Unsupported SQL literal in '+table);
        }
        values.push(value);skip();
        if(sql[i]===','){i++;continue;}
        if(sql[i]!==')')throw Error('Invalid SQL tuple.');
        i++;break;
      }
      if(values.length!==columns.length)throw Error('Column count differs for '+table);
      records.push({...Object.fromEntries(columns.map((column,n)=>[column,values[n]])),_tuple:sql.slice(start,i)});
      skip();if(sql[i]===','){i++;continue;}if(sql[i]!==';')throw Error('Unterminated INSERT.');position=i+1;break;
    }
  }
  return records;
}
export async function inspectBackup(directory,slug='ak-home-star-builders'){
  const manifest=JSON.parse(await readFile(join(directory,'manifest.json'),'utf8'));
  const bytes=await readFile(join(directory,'database.sql'));
  if(createHash('sha256').update(bytes).digest('hex')!==manifest.sqlHash)throw Error('SQL checksum mismatch.');
  const sql=bytes.toString('utf8');
  const identities=dumpTable(sql,'contractor_public_profiles');
  const identity=identities.find(p=>p.slug===slug);
  if(!identity)throw Error('This backup has no profile with slug '+slug);
  const tables={};
  for(const table of ['contractor_public_profiles','contractor_showcase_profiles','contractor_showcase_projects','contractor_showcase_media','contractor_showcase_ideabooks','contractor_list_categories'])tables[table]=dumpTable(sql,table).filter(row=>row.contractor_id===identity.contractor_id);
  return {manifest,identity,tables};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  inspectBackup(process.argv[2],process.argv[3]).then(({manifest,tables})=>console.log(JSON.stringify({backupId:manifest.id,projects:tables.contractor_showcase_projects.map(p=>({id:p.id,name:p.name,photos:tables.contractor_showcase_media.filter(m=>m.owner_id===p.id&&m.media_type==='image').length})),ideabooks:tables.contractor_showcase_ideabooks.map(p=>({id:p.id,name:p.name})),mediaRows:tables.contractor_showcase_media.length},null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
