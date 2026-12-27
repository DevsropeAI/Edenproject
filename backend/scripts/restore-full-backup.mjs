import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,mkdtemp,readFile,copyFile,writeFile,chmod,rm,lstat} from 'node:fs/promises';
import {join,resolve,dirname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {fileHash,runTar} from '../incremental-backup.mjs';

const exec=promisify(execFile);
const idPattern=/^[a-f0-9-]{36}$/;
const hashPattern=/^[a-f0-9]{64}$/;

// Reconstruct into a new directory first. This never imports SQL or overwrites
// the running application. Supply the archives listed in the chosen inventory.
export async function restoreBackupArchives({archives,latestId,output}){
  if(!idPattern.test(latestId))throw Error('Choose the full backup ID shown in Admin.');
  const temporary=await mkdtemp(join(tmpdir(),'qc-restore-'));
  const manifests=new Map(),objects=new Map();
  try{
    for(let i=0;i<archives.length;i++){
      const archive=resolve(archives[i]);
      const options={maxBuffer:64*1024*1024,windowsHide:true};
      const {stdout:names}=await exec('tar',['-tzf',archive],options);
      const {stdout:entries}=await exec('tar',['-tvzf',archive],options);
      if(entries.split(/\r?\n/).some(line=>line&&!['d','-'].includes(line[0])))throw Error('Archives must contain regular files and directories only.');
      if(names.split(/\r?\n/).some(name=>name&&!/^(?:\.\/)?(?:|objects\/?|objects\/[a-f0-9]{64}|manifest\.json|database\.sql|RESTORE\.txt|tools\/?|tools\/restore-full-backup\.mjs|incremental-backup\.mjs)$/.test(name)))throw Error('Unexpected archive entry.');
      const extracted=join(temporary,String(i));
      await mkdir(extracted,{mode:0o700});
      await runTar(['-xzf',archive,'-C',extracted]);
      const manifest=JSON.parse(await readFile(join(extracted,'manifest.json'),'utf8'));
      if(manifest.format!==1||!idPattern.test(manifest.id)||manifests.has(manifest.id))throw Error('Invalid or duplicate backup part.');
      manifests.set(manifest.id,{manifest,extracted});
      for(const name of names.split(/\r?\n/)){
        const hash=name.replace(/^\.\//,'').match(/^objects\/([a-f0-9]{64})$/)?.[1];
        if(hash)objects.set(hash,join(extracted,'objects',hash));
      }
    }
    const selected=manifests.get(latestId);
    if(!selected)throw Error('The selected backup archive is missing.');
    const {manifest,extracted}=selected;
    if(!hashPattern.test(manifest.sqlHash)||await fileHash(join(extracted,'database.sql'))!==manifest.sqlHash)throw Error('Database backup checksum mismatch.');
    if(!Array.isArray(manifest.parts)||manifest.parts.at(-1)!==latestId)throw Error('Invalid backup chain.');
    for(const id of manifest.parts)if(!manifests.has(id))throw Error('Missing backup part '+id+'.');
    const roots=new Map(manifest.roots.map(root=>[root.name,root]));
    const verified=new Set();
    for(const file of manifest.files){
      if(!roots.has(file.root)||!hashPattern.test(file.hash)||!objects.has(file.hash))throw Error('A required file is missing from the supplied parts.');
      if(!verified.has(file.hash)){
        const source=objects.get(file.hash);
        if(!(await lstat(source)).isFile()||await fileHash(source)!==file.hash)throw Error('Backup file checksum mismatch.');
        verified.add(file.hash);
      }
    }
    // The destination must be new, including when a previous restore failed.
    const destination=resolve(output);
    await mkdir(destination,{mode:0o700});
    for(const file of manifest.files){
      if(!/^[a-z0-9-]+$/.test(file.root))throw Error('Invalid restore folder.');
      const base=join(destination,'files',file.root);
      const target=resolve(base,file.path);
      if(!target.startsWith(base+sep))throw Error('Invalid restore path.');
      await mkdir(dirname(target),{recursive:true,mode:0o700});
      await copyFile(objects.get(file.hash),target);
      await chmod(target,file.mode&0o777);
    }
    await copyFile(join(extracted,'database.sql'),join(destination,'database.sql'));
    await chmod(join(destination,'database.sql'),0o600);
    await writeFile(join(destination,'restore-manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});
    return {files:manifest.files.length,output:destination};
  }finally{await rm(temporary,{recursive:true,force:true});}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [latestId,output,...archives]=process.argv.slice(2);
  if(!latestId||!output||!archives.length){
    console.error('Usage: node backend/scripts/restore-full-backup.mjs BACKUP_ID NEW_OUTPUT_FOLDER part1.tar.gz part2.tar.gz');
    process.exitCode=1;
  }else{
    restoreBackupArchives({archives,latestId,output}).then(result=>console.log('Verified and restored '+result.files+' files to '+result.output+'. Import database.sql and use restore-manifest.json to restore the recorded folders before starting services.'))
      .catch(error=>{console.error(error.message);process.exitCode=1;});
  }
}
