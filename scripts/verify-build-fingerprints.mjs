import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function verify(root,{hash,commit,run,attempt}){
  assert.match(hash??'',/^[a-f0-9]{64}$/,'missing canonical fingerprint');
  assert.match(commit??'',/^[a-f0-9]{40}$/,'missing commit identity');
  assert.match(run??'',/^\d+$/,'missing run identity');
  assert.ok(Number.isInteger(attempt)&&attempt>=1,'invalid workflow attempt');
  const expected=new Set(['chromium','webkit'].flatMap(browser=>[0,1,2,3,6,7,8].map(shard=>browser+'-'+shard)));
  const receipts=await readdir(root,{withFileTypes:true});
  assert.equal(receipts.length,expected.size,'every shard must provide exactly one receipt');
  for(const folder of receipts){
    assert.ok(folder.isDirectory(),'expected an artifact directory');
    const prefix='qa-fingerprint-'+run+'-';
    assert.ok(folder.name.startsWith(prefix),'receipt belongs to this run');
    const key=folder.name.slice(prefix.length);
    assert.ok(expected.delete(key),'unexpected or duplicate shard '+key);
    const files=await readdir(join(root,folder.name));
    assert.deepEqual(files,[key+'.json'],'exactly one expected receipt file');
    const receipt=JSON.parse(await readFile(join(root,folder.name,files[0]),'utf8'));
    assert.equal(receipt.browser+'-'+receipt.shard,key);
    assert.equal(receipt.commit,commit,'receipt commit mismatch: '+key);
    assert.equal(receipt.run,run,'receipt run mismatch: '+key);
    // Successful jobs retained by a failed-job retry are valid for the same
    // run and commit. A rerun replaces its own receipt on success.
    assert.ok(Number.isInteger(receipt.attempt)&&receipt.attempt>=1&&receipt.attempt<=attempt,'invalid receipt attempt');
    assert.equal(receipt.hash,hash,'build mismatch: '+key);
  }
  assert.equal(expected.size,0,'missing shards');
  console.log('All 14 successful QA fingerprints match canonical '+hash);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await verify(process.argv[2],{hash:process.env.CANONICAL_HASH,commit:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,attempt:Number(process.env.GITHUB_RUN_ATTEMPT)});
}
