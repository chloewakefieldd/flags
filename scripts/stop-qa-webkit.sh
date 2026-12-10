#!/usr/bin/env bash
set -euo pipefail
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
  exit 1
fi
