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
    bash scripts/stop-qa-webkit.sh || status=1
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
# Five disjoint responsive shards still exercise every original case.
case "$QA_SHARD_INDEX" in
  0|1|2|3) node tests/responsive.mjs ;;
  4)
    # Do not compete with the layout browser while Chromium populates CacheStorage.
    # Both suites still run independently against the production artifact.
    node tests/responsive.mjs
    env -u QA_WEBKIT_ENDPOINT node tests/offline.mjs
    ;;
  6) QA_FEATURE_SUITE=main-late node tests/features.mjs ;;
  7)
    # Isolated contexts: the shorter practice suite and the independent
    # compact viewport sweep can overlap without serialising the late journey.
    QA_FEATURE_SUITE=practice node tests/features.mjs > /tmp/flags-features-practice.log 2>&1 &
    practice=$!
    QA_FEATURE_SUITE=world-layout node tests/features.mjs > /tmp/flags-features-world-layout.log 2>&1 &
    world=$!
    status=0
    wait "$practice" || status=1
    cat /tmp/flags-features-practice.log
    wait "$world" || status=1
    cat /tmp/flags-features-world-layout.log
    [[ "$status" == 0 ]]
    ;;
  8)
    # Independent contexts; balance early checks with the shorter safe
    # suite rather than contending with the real animation tests.
    QA_FEATURE_SUITE=main-early node tests/features.mjs > /tmp/flags-features-early.log 2>&1 &
    early=$!
    QA_FEATURE_SUITE=safe node tests/features.mjs > /tmp/flags-features-safe.log 2>&1 &
    safe=$!
    status=0
    wait "$early" || status=1
    cat /tmp/flags-features-early.log
    wait "$safe" || status=1
    cat /tmp/flags-features-safe.log
    [[ "$status" == 0 ]]
    ;;
  *) echo "Unknown QA shard: $QA_SHARD_INDEX" >&2; exit 1 ;;
esac
echo "All assertions and test clients completed at $(date -u +%FT%TZ)"
