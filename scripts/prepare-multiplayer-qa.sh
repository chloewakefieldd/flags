#!/usr/bin/env bash
set -euo pipefail
# Independent installs avoid competing writes to node_modules. Reuse the
# same pinned Playwright client as general QA; install OS dependencies only
# if the actual browser preflight fails.
(
  npm ci --no-audit --no-fund --prefer-offline
  npm run build
) > "$RUNNER_TEMP/multiplayer-build.log" 2>&1 &
build=$!
started=$SECONDS
npm ci --prefix ci/worker-tools --no-audit --no-fund --prefer-offline > "$RUNNER_TEMP/multiplayer-tools.log" 2>&1 &
tools=$!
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
echo "Application build collected at ${SECONDS}s (shell elapsed)"
wait "$tools" || status=1
cat "$RUNNER_TEMP/multiplayer-tools.log"
echo "Worker dependencies collected after $((SECONDS-started))s"
if [[ "$status" != 0 ]]; then
  wait "$browser" || true
  cat "$RUNNER_TEMP/multiplayer-browser.log"
  exit "$status"
fi
# The server build is ready. Start both origins while browser preflight
# continues, and retain one cleanup trap for the entire test lifecycle.
ci/worker-tools/node_modules/.bin/wrangler dev tests/fixtures/multiplayer-clock-worker.js --local --persist-to "$RUNNER_TEMP/multiplayer-clock-storage" --ip 127.0.0.1 --port 8787 --var ALLOWED_ORIGINS:http://127.0.0.1:5173 > /tmp/flags-worker.log 2>&1 &
worker=$!
node_modules/.bin/vite preview --host 127.0.0.1 --port 5173 --strictPort > /tmp/flags-vite.log 2>&1 &
vite=$!
cleanup() {
  local status=$?
  trap - EXIT
  kill "$worker" "$vite" 2>/dev/null || true
  cat /tmp/flags-worker.log /tmp/flags-vite.log
  if [[ -s "$RUNNER_TEMP/qa-webkit-endpoint" ]] && [[ "$(cat "$RUNNER_TEMP/qa-browser-mode" 2>/dev/null || true)" == webkit-native ]]; then
    bash scripts/stop-qa-webkit.sh || status=1
  fi
  exit "$status"
}
trap cleanup EXIT
wait "$browser" || status=1
cat "$RUNNER_TEMP/multiplayer-browser.log"
echo "Browser preparation collected after $((SECONDS-started))s"
[[ "$status" == 0 ]] || exit "$status"
mkdir -p node_modules
cp -a "$client/node_modules/playwright" "$client/node_modules/playwright-core" node_modules/
if [[ "$(cat "$RUNNER_TEMP/qa-browser-mode" 2>/dev/null || true)" == webkit-native ]]; then
  export QA_WEBKIT_ENDPOINT="$(cat "$RUNNER_TEMP/qa-webkit-endpoint")"
fi
ready=false
for i in {1..120}; do
  if curl --max-time 1 -fsS http://127.0.0.1:8787/health >/dev/null 2>&1 && curl --max-time 1 -fsS http://127.0.0.1:5173/ >/dev/null 2>&1; then ready=true; break; fi
  sleep 0.25
done
[[ "$ready" == true ]] || { echo "Local QA origins failed to start"; exit 1; }
echo "Both origins and browser ready after $((SECONDS-started))s"
# Two isolated browser-context pairs and rooms share the local
# Worker and static server. Advance only countdowns explicitly; the normal
# Worker and live integration jobs still exercise real alarms and timers.
export QA_CONTROLLED_COUNTDOWNS=1
QA_MULTIPLAYER_SUITE=journey node tests/multiplayer-browser.mjs > /tmp/flags-journey.log 2>&1 &
journey=$!
QA_MULTIPLAYER_SUITE=modes node tests/multiplayer-browser.mjs > /tmp/flags-modes.log 2>&1 &
modes=$!
status=0
wait "$journey" || status=1
cat /tmp/flags-journey.log
wait "$modes" || status=1
cat /tmp/flags-modes.log
exit "$status"
