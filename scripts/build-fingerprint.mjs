import {createHash} from 'node:crypto';
import {readdir,readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function fingerprint(root){
  const hash=createHash('sha256');
  // Hash the complete sorted relative path/size/content manifest, not mtimes,
  // ownership, filesystem order or tar metadata. Reject symlinks/special files.
  async function walk(dir,prefix=''){
    const entries=(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    for(const entry of entries){
      const relative=prefix+entry.name,path=join(dir,entry.name);
      const stat=await lstat(path);
      if(stat.isDirectory()){
        hash.update(JSON.stringify(['directory',relative])+'\n');
        await walk(path,relative+'/');
      }else if(stat.isFile()){
        const data=await readFile(path);
        hash.update(JSON.stringify(['file',relative,data.length,createHash('sha256').update(data).digest('hex')])+'\n');
      }else throw Error('Unexpected build entry: '+relative);
    }
  }
  if(!(await lstat(join(root,'index.html'))).isFile())throw Error('Missing production index.html');
  await walk(root);
  return hash.digest('hex');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(await fingerprint(process.argv[2]??'dist'));
