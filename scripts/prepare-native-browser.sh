#!/usr/bin/env bash
set -euo pipefail
case "$QA_BROWSER" in chromium|webkit) ;; *) exit 1 ;; esac
if [[ "$QA_BROWSER" == chromium ]]; then
  for attempt in {1..100}; do
    [[ -s "$RUNNER_TEMP/qa-chromium-prefetch" ]] && break
    sleep 0.1
  done
fi
node_bin=""
if [[ -s "$RUNNER_TEMP/qa-prefetch-node" ]]; then
  node_bin=$(cat "$RUNNER_TEMP/qa-prefetch-node")
else
  for candidate in "$RUNNER_TOOL_CACHE"/node/22.*/x64/bin; do
    [[ -x "$candidate/node" ]] && node_bin="$candidate"
  done
  if [[ -z "$node_bin" ]]; then node_bin=$(dirname "$(command -v node)"); fi
fi
[[ "$("$node_bin/node" -p 'process.versions.node.split(".")[0]')" == 22 ]]
export PATH="$node_bin:$PATH"
printf '%s\n' "$node_bin" > "$RUNNER_TEMP/qa-node-bin"
export PLAYWRIGHT_BROWSERS_PATH="$RUNNER_TEMP/qa-browsers"
if [[ "$QA_BROWSER" == chromium && "$(cat "$RUNNER_TEMP/qa-chromium-prefetch" 2>/dev/null || true)" == ready ]]; then
  # The early installation has completed; use its exact verified package.
  mv "$RUNNER_TEMP/qa-prefetch-chromium-browsers" "$PLAYWRIGHT_BROWSERS_PATH"
  mv "$RUNNER_TEMP/qa-prefetch-client-files" "$RUNNER_TEMP/native-playwright"
else
  export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
  npm install --prefix "$RUNNER_TEMP/native-playwright" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.55.0
  unset PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD
  client="$RUNNER_TEMP/native-playwright/node_modules/playwright"
  if [[ "$QA_BROWSER" == chromium ]]; then
    node "$client/cli.js" install --only-shell chromium
  else
    node "$client/cli.js" install webkit
  fi
fi
# Verify the same version, actual engine launch, isolated context, page
# execution and SVG decoding before the test runner is selected.
node --input-type=commonjs <<'NODE'
const assert=require('node:assert/strict');
const path=process.env.RUNNER_TEMP+'/native-playwright/node_modules/';
for(const name of ['playwright','playwright-core'])assert.equal(require(path+name+'/package.json').version,'1.55.0');
(async()=>{
  const browser=await require(path+'playwright')[process.env.QA_BROWSER].launch({headless:true,timeout:5000});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    try{
      const page=await context.newPage();
      await page.setContent('<img src="data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2210%22%20height=%2210%22/%3E">');
      await page.waitForFunction(()=>document.querySelector('img').naturalWidth===10,{},{timeout:3000});
    }finally{await context.close();}
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
NODE
