#!/usr/bin/env bash
set -euo pipefail
# Native Chromium passed the full QA suite on the Ubuntu host. WebKit uses
# Docker directly in the workflow. No paid runner or browser substitution.
# A bounded Chromium native attempt retains its Docker setup fallback.
[[ "$QA_BROWSER" == chromium ]]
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
