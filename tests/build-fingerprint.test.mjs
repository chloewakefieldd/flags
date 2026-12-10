import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fingerprint} from '../scripts/build-fingerprint.mjs';
import {verify} from '../scripts/verify-build-fingerprints.mjs';

test('fingerprint ignores metadata and order but detects bytes and paths',async()=>{
  const root=await mkdtemp(join(tmpdir(),'flags-build-'));
  try{
    const a=join(root,'a'),b=join(root,'b');
    for(const dir of [a,b])await mkdir(join(dir,'assets'),{recursive:true});
    await writeFile(join(a,'index.html'),'abc');
    await writeFile(join(a,'assets','file'),'123');
    await writeFile(join(b,'assets','file'),'123');
    await writeFile(join(b,'index.html'),'abc');
    await utimes(join(b,'index.html'),0,0);
    const hash=await fingerprint(a);
    assert.equal(await fingerprint(b),hash);
    await writeFile(join(b,'assets','file'),'124');
    assert.notEqual(await fingerprint(b),hash);
    await writeFile(join(b,'assets','file'),'123');
    await writeFile(join(b,'extra'),'');
    assert.notEqual(await fingerprint(b),hash);
    await rm(join(b,'extra'));
    await symlink(join(b,'index.html'),join(b,'link'));
    await assert.rejects(fingerprint(b),/Unexpected build entry/);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('verification fails closed on missing, mismatched or foreign receipts',async()=>{
  const root=await mkdtemp(join(tmpdir(),'flags-receipts-'));
  const input={hash:'a'.repeat(64),commit:'b'.repeat(40),run:'123',attempt:2};
  try{
    for(const browser of ['chromium','webkit'])for(const shard of [0,1,2,3,6,7,8]){
      const key=browser+'-'+shard,dir=join(root,'qa-fingerprint-123-'+key);
      await mkdir(dir);
      await writeFile(join(dir,key+'.json'),JSON.stringify({...input,browser,shard,attempt:1}));
    }
    await verify(root,input);
    const path=join(root,'qa-fingerprint-123-webkit-8','webkit-8.json');
    await writeFile(path,JSON.stringify({...input,browser:'webkit',shard:8,hash:'c'.repeat(64)}));
    await assert.rejects(verify(root,input),/build mismatch/);
    await writeFile(path,JSON.stringify({...input,browser:'webkit',shard:8,commit:'c'.repeat(40)}));
    await assert.rejects(verify(root,input),/commit mismatch/);
    await rm(join(root,'qa-fingerprint-123-webkit-8'),{recursive:true});
    await assert.rejects(verify(root,input),/exactly one receipt/);
  }finally{await rm(root,{recursive:true,force:true});}
});
