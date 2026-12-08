// Allow independent QA runners to prepare while the single production build runs.
// The build must be successful in the current run (including retained jobs on a retry).
// Do not accept an artifact from an earlier workflow run or an unfinished build.
import {setTimeout as sleep} from 'node:timers/promises';
import {appendFileSync} from 'node:fs';
const {GITHUB_API_URL,GITHUB_REPOSITORY,GITHUB_RUN_ID,GH_TOKEN}=process.env;
if(!GITHUB_API_URL||!GITHUB_REPOSITORY||!GITHUB_RUN_ID||!GH_TOKEN)throw Error('Missing GitHub Actions environment');
const url=GITHUB_API_URL+'/repos/'+GITHUB_REPOSITORY+'/actions/runs/'+GITHUB_RUN_ID+'/jobs?per_page=100';
const deadline=Date.now()+90_000;
const early=process.argv.includes('--artifact-ready');
const pages=process.argv.includes('--pages-artifact');
function ready(build){
  if(pages){
    if(!Number.isInteger(build.run_attempt)||build.run_attempt<1||!process.env.GITHUB_OUTPUT)throw Error('Missing build attempt or action output');
    const name='github-pages-'+GITHUB_RUN_ID+'-'+build.run_attempt;
    appendFileSync(process.env.GITHUB_OUTPUT,'name='+name+'\n');
    console.log('Shared Pages artifact: '+name);
  }
  process.exit(0);
}
while(Date.now()<deadline){
  let jobs;
  try{
    const response=await fetch(url,{headers:{Authorization:'Bearer '+GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(5000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    jobs=(await response.json()).jobs;
  }catch(error){
    console.log('Waiting for build status: '+error.message);
    await sleep(2000);
    continue;
  }
  const build=jobs.find(job=>job.name==='build'||job.name.endsWith(' / build'));
  if(build?.status==='completed'){
    if(build.conclusion!=='success')throw Error('Production build did not pass: '+build.conclusion);
    console.log('Production build passed; downloading the tested artifact.');
    ready(build);
  }
  if(pages&&build?.status==='in_progress'&&build.steps?.some(step=>step.name==='Upload shared production artifact'&&step.status==='completed'&&step.conclusion==='success')){
    ready(build);
  }
  // Upload happens after build, unit tests, TypeScript, asset report and
  // runtime checks. The QA job still checks final build success after its tests,
  // and publication retains the native needs: qa gate.
  if(early&&build?.status==='in_progress'&&build.steps?.some(step=>step.name==='Upload validated QA build'&&step.status==='completed'&&step.conclusion==='success')){
    console.log('Validated QA artifact uploaded; starting browser tests while Pages preparation finishes.');
    process.exit(0);
  }
  await sleep(pages?750:1000);
}
throw Error('Timed out waiting for the production build');
