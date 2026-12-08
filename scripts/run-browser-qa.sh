#!/usr/bin/env bash
set -euo pipefail
if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 22 ]]; then
  echo 'Expected Node 22 in the pinned Playwright image' >&2
  exit 1
fi
# Fallback environments may not have completed the early client download.
if [[ ! -f node_modules/playwright/package.json || ! -f node_modules/playwright-core/package.json ]]; then
  client=$(mktemp -d)
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --prefix "$client" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.55.0
  mkdir -p node_modules
  cp -a "$client/node_modules/playwright" "$client/node_modules/playwright-core" node_modules/
  rm -rf "$client"
fi
node -e 'for(const name of ["playwright","playwright-core"])if(require(name+"/package.json").version!=="1.55.0")throw Error(name+" version mismatch")'
node scripts/serve-qa-build.mjs > /tmp/flags-qa-server.log 2>&1 &
server=$!
cleanup() {
  local status=$?
  trap - EXIT
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
  if [[ -n "${QA_WEBKIT_ENDPOINT:-}" ]]; then
    touch "$RUNNER_TEMP/qa-webkit-stop"
    for attempt in {1..100}; do
      [[ -s "$RUNNER_TEMP/qa-webkit-finished" ]] && break
      sleep 0.1
    done
    cat "$RUNNER_TEMP/qa-webkit-server.log" || true
    if [[ "$(cat "$RUNNER_TEMP/qa-webkit-finished" 2>/dev/null || true)" != success ]]; then
      echo "::error::Managed WebKit server did not complete verified cleanup"
      if [[ -s "$RUNNER_TEMP/qa-webkit-pid" ]]; then
        kill "$(cat "$RUNNER_TEMP/qa-webkit-pid")" 2>/dev/null || true
      fi
      if [[ "$status" == 0 ]]; then status=1; fi
    fi
  fi
  exit "$status"
}
trap cleanup EXIT
for attempt in {1..100}; do
  if curl --max-time 1 --fail --silent http://127.0.0.1:4173/ >/dev/null; then break; fi
  if ! kill -0 "$server" 2>/dev/null; then break; fi
  sleep 0.1
done
if ! curl --fail --silent http://127.0.0.1:4173/ >/dev/null; then
  cat /tmp/flags-qa-server.log
  exit 1
fi
# Keep heavier feature scenarios off the layout runners.
# Six disjoint responsive shards still exercise every original case.
case "$QA_SHARD_INDEX" in
  0|1|2|3|4) node tests/responsive.mjs ;;
  5)
    node tests/responsive.mjs & layout_pid=$!
    # Keep the disconnected-origin test in its own browser process.
    env -u QA_WEBKIT_ENDPOINT node tests/offline.mjs & offline_pid=$!
    result=0
    wait "$layout_pid" || result=1
    wait "$offline_pid" || result=1
    if [[ "$result" != 0 ]]; then exit "$result"; fi
    ;;
  6) QA_FEATURE_SUITE=main node tests/features.mjs ;;
  7) QA_FEATURE_SUITE=practice node tests/features.mjs ;;
  8) QA_FEATURE_SUITE=safe node tests/features.mjs ;;
  *) echo "Unknown QA shard: $QA_SHARD_INDEX" >&2; exit 1 ;;
esac
echo "All assertions and test clients completed at $(date -u +%FT%TZ)"
