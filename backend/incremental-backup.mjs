import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {mkdir,readdir,lstat,copyFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';

const project=resolve(fileURLToPath(new URL('../',import.meta.url)));
export function backupRoots(env=process.env){
  const privateMedia=join(homedir(),'QualityCopilot-private-media');
  return [
    {name:'code',path:project,required:true},
    {name:'showcase',path:env.QC_SHOWCASE_MEDIA_DIR||join(privateMedia,'showcase')},
    {name:'site-assets',path:env.QC_SITE_ASSET_DIR||join(privateMedia,'site-assets')},
    {name:'portfolio',path:env.QC_PORTFOLIO_MEDIA_DIR||join(privateMedia,'portfolio')},
    {name:'website-projects',path:env.QC_PROJECT_MEDIA_DIR||join(privateMedia,'website-projects')},
    {name:'admin-credentials',path:env.EDEN_ADMIN_CREDENTIAL_FILE||join(homedir(),'.qualitycopilot-admin','credential.json')},
    {name:'nginx',path:'/etc/nginx/sites-available'},
    {name:'pm2',path:join(homedir(),'.pm2','dump.pm2')},
  ];
}

export async function fileHash(file){
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  return hash.digest('hex');
}

export async function runTar(args){
  await new Promise((done,reject)=>{
    const child=spawn('tar',args,{shell:false,windowsHide:true,stdio:['ignore','ignore','pipe']});
    child.stderr.resume();
    child.once('error',reject);
    child.once('close',code=>code===0?done():reject(Error('Archive creation failed. Check tar installation and disk space.')));
  });
}

// Each archive contains fresh SQL, the complete restore inventory, and only
// content absent from its previous completed inventory. Large files are streamed.
export async function buildIncrementalBackup({id,root,sql,previous,roots=backupRoots(),progress=async()=>{}}){
  const staging=join(root,id+'.stage'),archive=join(root,id+'.tar.gz');
  const known=new Set(previous?.files.map(file=>file.hash)??[]),added=new Set();
  const files=[],locations=[];
  const skipped=new Set(['node_modules','.next','.git','.dart_tool','build','.gradle','private-backups']);
  const backupRoot=resolve(root);
  await mkdir(join(staging,'objects'),{recursive:true,mode:0o700});
  try{
    async function walk(base,file,name){
      if(resolve(file)===backupRoot)return;
      const info=await lstat(file);
      if(info.isSymbolicLink())throw Error('Backup source contains a symbolic link. Configure a real directory for '+name+'.');
      if(info.isDirectory()){
        for(const entry of await readdir(file)){
          if(base.name==='code'&&skipped.has(entry))continue;
          await walk(base,join(file,entry),name?name+'/'+entry:entry);
        }
        return;
      }
      if(!info.isFile())throw Error('Unsupported file in backup source.');
      const hash=await fileHash(file);
      if(!known.has(hash)&&!added.has(hash)){
        const target=join(staging,'objects',hash);
        await copyFile(file,target);
        if(await fileHash(target)!==hash)throw Error('A source file changed during backup. Retry when file updates finish.');
        added.add(hash);
      }
      const after=await stat(file);
      if(info.size!==after.size||info.mtimeMs!==after.mtimeMs)throw Error('A source file changed during backup.');
      files.push({root:base.name,path:name||file.split(/[\\/]/).at(-1),hash,bytes:info.size,mode:info.mode&0o777});
      if(files.length%100===0)await progress(files.length,added.size);
    }
    for(const source of roots){
      const base={...source,path:resolve(source.path)};
      try{await lstat(base.path);}catch(error){
        if(error.code==='ENOENT'&&!base.required){locations.push({...base,missing:true});continue;}
        throw error;
      }
      const info=await lstat(base.path);
      locations.push({...base,isFile:info.isFile()});
      await walk(base,base.path,'');
    }
    const manifest={format:1,id,createdAt:new Date().toISOString(),sqlHash:await fileHash(sql),
      parts:[...(previous?.parts??[]),id],roots:locations,files};
    await copyFile(sql,join(staging,'database.sql'));
    await writeFile(join(staging,'manifest.json'),JSON.stringify(manifest),{mode:0o600});
    await mkdir(join(staging,'tools'),{mode:0o700});
    await copyFile(fileURLToPath(new URL('./scripts/restore-full-backup.mjs',import.meta.url)),join(staging,'tools','restore-full-backup.mjs'));
    await copyFile(fileURLToPath(import.meta.url),join(staging,'incremental-backup.mjs'));
    await writeFile(join(staging,'RESTORE.txt'),
      'Keep every archive listed in manifest.json parts. Extract tools/restore-full-backup.mjs and incremental-backup.mjs from this archive into a temporary folder. With Node.js installed, run:\n'+
      'node tools/restore-full-backup.mjs '+id+' /path/to/new-restore-folder /path/to/downloads/*.tar.gz\n'+
      'The tool verifies checksums and reconstructs the selected snapshot in the new folder. Import database.sql and copy files from files/<root-name> to their original or reconfigured locations listed in restore-manifest.json before starting services. Install application dependencies from the lockfiles and rebuild apps. External YouTube and Drive content is represented by its database links. Certificates may need to be issued again on the replacement server.\n', {mode:0o600});
    await runTar(['-czf',archive+'.partial','-C',staging,'.']);
    await rename(archive+'.partial',archive);
    await writeFile(join(root,id+'.manifest.json'),JSON.stringify(manifest),{mode:0o600});
    return {archiveBytes:(await stat(archive)).size,totalFiles:files.length,newFiles:added.size,parts:manifest.parts};
  }finally{
    await rm(staging,{recursive:true,force:true});
    await rm(archive+'.partial',{force:true});
  }
}
