#!/usr/bin/env bash
set -euo pipefail
if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 22 ]]; then
  echo 'Expected Node 22 in the pinned Playwright image' >&2
  exit 1
fi
node scripts/serve-qa-build.mjs > /tmp/flags-qa-server.log 2>&1 &
server=$!
cleanup() {
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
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
    node tests/offline.mjs & offline_pid=$!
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
echo "All assertions and browser shutdown completed at $(date -u +%FT%TZ)"
