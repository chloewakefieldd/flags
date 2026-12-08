#!/usr/bin/env bash
set -euo pipefail
# Prepare exactly the browser needed by this shard. No apt, paid runner,
# persistent registry, or browser version substitution. A bounded native
# attempt is followed by the known-good container only on setup failure.
started=$SECONDS
write_mode() {
  printf '%s\n' "$1" > "$RUNNER_TEMP/qa-browser-mode.tmp"
  mv "$RUNNER_TEMP/qa-browser-mode.tmp" "$RUNNER_TEMP/qa-browser-mode"
}
if timeout --kill-after=2s 25s bash scripts/prepare-native-browser.sh; then
  echo "Native $QA_BROWSER ready in $((SECONDS-started))s"
  write_mode native
else
  echo "Native preparation unavailable; using the pinned Docker image"
  if timeout --kill-after=5s 100s docker pull "$QA_IMAGE"; then
    echo "Docker fallback ready in $((SECONDS-started))s"
    write_mode docker
  else
    write_mode failed
    exit 1
  fi
fi
