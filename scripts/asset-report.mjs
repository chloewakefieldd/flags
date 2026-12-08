import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
async function walk(dir,prefix=''){
  const out=[];
  for(const item of await readdir(dir,{withFileTypes:true})){
    const path=prefix+item.name;
    if(item.isDirectory())out.push(...await walk(join(dir,item.name),path+'/'));
    else out.push(path);
  }
  return out;
}
const groups={};
const paths=await walk('dist');
for(const path of paths){
  const data=await readFile(join('dist',path));
  const group=path.startsWith('flags/')?'Flags':path.startsWith('geography/')?'Geography':path.startsWith('fonts/')?'Fonts':path.startsWith('assets/')?'App bundles':'Other';
  const entry=groups[group]??={files:0,bytes:0,gzip:0,brotli:0};
  entry.files++;entry.bytes+=data.length;entry.gzip+=gzipSync(data).length;
  entry.brotli+=brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}).length;
}
console.table(groups);
console.log('Raw bytes and hypothetical HTTP compression sizes; not measured transfer sizes.');
