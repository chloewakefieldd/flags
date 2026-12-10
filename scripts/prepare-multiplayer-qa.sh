#!/usr/bin/env bash
set -euo pipefail
# Independent installs avoid competing writes to node_modules. Reuse the
# same pinned Playwright client as general QA; install OS dependencies only
# if the actual browser preflight fails.
(
  npm ci --no-audit --no-fund --prefer-offline
  npm run build
  npm install --no-save --package-lock=false --no-audit --no-fund --prefer-offline wrangler@4
) > "$RUNNER_TEMP/multiplayer-build.log" 2>&1 &
build=$!
export client="$RUNNER_TEMP/multiplayer-client"
(
  export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
  npm install --prefix "$client" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.55.0
  unset PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD
  cli="$client/node_modules/playwright/cli.js"
  args=("$QA_BROWSER")
  if [[ "$QA_BROWSER" == chromium ]]; then args=(--only-shell chromium); fi
  node "$cli" install "${args[@]}"
  preflight() {
    CLIENT="$client" node --input-type=commonjs <<'NODE'
const assert=require('node:assert/strict');
const root=process.env.CLIENT+'/node_modules/';
for(const name of ['playwright','playwright-core'])assert.equal(require(root+name+'/package.json').version,'1.55.0');
(async()=>{
  const browser=await require(root+'playwright')[process.env.QA_BROWSER].launch({headless:true,timeout:10000});
  try{
    const page=await browser.newPage();
    await page.setContent('<p>browser ready</p>');
    assert.equal(await page.locator('p').innerText(),'browser ready');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
NODE
  }
  if ! timeout --kill-after=2s 20s bash -c "$(declare -f preflight); preflight" ; then
    # The browser was not usable on this runner. Fix setup before tests,
    # never rerun a failed application assertion in a different environment.
    node "$cli" install-deps "$QA_BROWSER"
    timeout --kill-after=2s 20s bash -c "$(declare -f preflight); preflight"
  fi
) > "$RUNNER_TEMP/multiplayer-browser.log" 2>&1 &
browser=$!
status=0
wait "$build" || status=1
cat "$RUNNER_TEMP/multiplayer-build.log"
wait "$browser" || status=1
cat "$RUNNER_TEMP/multiplayer-browser.log"
[[ "$status" == 0 ]] || exit "$status"
mkdir -p node_modules
cp -a "$client/node_modules/playwright" "$client/node_modules/playwright-core" node_modules/
