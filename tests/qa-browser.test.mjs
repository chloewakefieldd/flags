import test from 'node:test';
import assert from 'node:assert/strict';
import {closeManagedServer,launchQaBrowser} from './qa-browser.mjs';
test('managed browser closes gracefully without a kill',async()=>{
  let killed=0;
  await closeManagedServer({close:async()=>{},kill:async()=>{killed++;}});
  assert.equal(killed,0);
});
test('stalled browser shutdown triggers kill and waits for termination',async()=>{
  let killed=false;
  await closeManagedServer({close:()=>new Promise(()=>{}),kill:async()=>{killed=true;}},{graceMs:5,killMs:100});
  assert.equal(killed,true);
});
test('failed browser termination still fails QA',async()=>{
  await assert.rejects(closeManagedServer({close:()=>new Promise(()=>{}),kill:async()=>{throw Error('kill failed');}},{graceMs:5,killMs:100}),/kill failed/);
});
test('termination timeout fails QA',async()=>{
  await assert.rejects(closeManagedServer({close:()=>new Promise(()=>{}),kill:()=>new Promise(()=>{})},{graceMs:5,killMs:5}),/termination timed out/);
});
test('Chromium keeps its original launch and close behavior',async()=>{
  let closed=0;
  const browser={close:async()=>{closed++;}};
  const engine={name:()=> 'chromium',launch:async()=>browser};
  const session=await launchQaBrowser(engine);
  assert.equal(session.browser,browser);
  await session.close();
  assert.equal(closed,1);
});
