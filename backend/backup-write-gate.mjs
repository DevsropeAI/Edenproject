import {mkdir,writeFile,readFile,readdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

export function createBackupWriteGate(root){
  const directory=join(root,'active-writes'),freeze=join(root,'assets-freeze.json');
  const busy=()=>Object.assign(Error('A full backup is running. Try saving again when it finishes.'),{status:503});
  async function live(file){
    let record;
    try{record=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code==='ENOENT')return false;if(error instanceof SyntaxError)return true;throw error;}
    try{process.kill(record.pid,0);return true;}
    catch(error){if(error.code!=='ESRCH')return true;await unlink(file).catch(()=>{});return false;}
  }
  async function enter(){
    await mkdir(directory,{recursive:true,mode:0o700});
    if(await live(freeze))throw busy();
    const file=join(directory,randomUUID()+'.json');
    await writeFile(file,JSON.stringify({pid:process.pid}),{mode:0o600,flag:'wx'});
    if(await live(freeze)){await unlink(file);throw busy();}
    return ()=>unlink(file).catch(()=>{});
  }
  async function pause(){
    await mkdir(directory,{recursive:true,mode:0o700});
    if(await live(freeze))throw busy();
    await writeFile(freeze,JSON.stringify({pid:process.pid}),{mode:0o600,flag:'wx'});
    const resume=()=>unlink(freeze).catch(()=>{});
    try{
      const deadline=Date.now()+120000;
      while(true){
        const active=await Promise.all((await readdir(directory)).map(name=>live(join(directory,name))));
        if(!active.some(Boolean))break;
        if(Date.now()>deadline)throw Error('Uploads are still running. Retry the backup after they finish.');
        await new Promise(resolve=>setTimeout(resolve,200));
      }
      return resume;
    }catch(error){await resume();throw error;}
  }
  return {enter,pause};
}
