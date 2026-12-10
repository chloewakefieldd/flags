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
export client="$RUNNER_TEMP/qa-prefetch-client-files"
(
  if [[ "$QA_BROWSER" == webkit ]]; then
    (
      mode=failed
      if curl --fail --location --silent --show-error --max-time 20 "$WEBKIT_ARCHIVE_URL" -o "$RUNNER_TEMP/webkit-native.tar.zst" &&
         printf '%s  %s\n' "$WEBKIT_ARCHIVE_SHA256" "$RUNNER_TEMP/webkit-native.tar.zst" | sha256sum -c - &&
         mkdir -p "$RUNNER_TEMP/native-webkit" &&
         timeout --kill-after=2s 15s tar --zstd -xf "$RUNNER_TEMP/webkit-native.tar.zst" -C "$RUNNER_TEMP/native-webkit"; then
        mode=ready
      fi
      printf '%s\n' "$mode" > "$RUNNER_TEMP/qa-webkit-download.tmp"
      mv "$RUNNER_TEMP/qa-webkit-download.tmp" "$RUNNER_TEMP/qa-webkit-download"
    ) > "$RUNNER_TEMP/qa-webkit-download.log" 2>&1 &
    archive=$!
  fi
  export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
  npm install --prefix "$client" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.55.0
  unset PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD
  if [[ "$QA_BROWSER" == webkit ]]; then
    printf 'ready\n' > "$RUNNER_TEMP/qa-prefetch-client"
    # The same verified archive, loader and browser-server preflight used by
    # general QA. Fall back to official installation only before assertions.
    if QA_NATIVE_ONLY=1 bash scripts/prepare-browser-environment.sh &&
       [[ "$(cat "$RUNNER_TEMP/qa-browser-mode")" == webkit-native ]]; then
      wait "$archive"
      exit 0
    fi
    wait "$archive"
  fi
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
