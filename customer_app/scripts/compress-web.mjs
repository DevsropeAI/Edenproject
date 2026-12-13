import {readdir,readFile,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {gzipSync} from 'node:zlib';

// Run after `flutter build web --release`. Writes only adjacent .gz artifacts.
const root=fileURLToPath(new URL('../build/web/',import.meta.url));
await stat(join(root,'index.html'));
let total=0,compressed=0,count=0;
async function visit(directory){
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const file=resolve(directory,entry.name);
    if(entry.isDirectory()){await visit(file);continue;}
    if(!entry.isFile()||! /\.(js|mjs|wasm|json|css|svg|ttf|otf|html)$/.test(entry.name)||entry.name.endsWith('.map'))continue;
    const input=await readFile(file);
    if(input.length<1024)continue;
    const output=gzipSync(input,{level:9});
    if(output.length>=input.length)continue;
    await writeFile(file+'.gz',output);
    total+=input.length;compressed+=output.length;count++;
  }
}
await visit(root);
console.log(`Prepared ${count} compressed files: ${(total/1048576).toFixed(2)} MiB → ${(compressed/1048576).toFixed(2)} MiB. Serve with nginx gzip_static, or enable dynamic gzip.`);
