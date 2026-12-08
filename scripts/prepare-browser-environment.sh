#!/usr/bin/env bash
set -euo pipefail
# Only fall back on environment setup failure, never on a QA assertion.
started=$SECONDS
write_mode() {
  printf '%s\n' "$1" > "$RUNNER_TEMP/qa-browser-mode.tmp"
  mv "$RUNNER_TEMP/qa-browser-mode.tmp" "$RUNNER_TEMP/qa-browser-mode"
}
docker_fallback() {
  echo "Native preparation unavailable; using the pinned Docker image"
  if timeout --kill-after=5s 100s docker pull "$QA_IMAGE"; then
    echo "Docker fallback ready in $((SECONDS-started))s"
    write_mode docker
  else
    write_mode failed
    exit 1
  fi
}
case "$QA_BROWSER" in
  chromium)
    if timeout --kill-after=2s 25s bash scripts/prepare-native-browser.sh; then
      echo "Native Chromium ready in $((SECONDS-started))s"
      write_mode native
    else
      docker_fallback
    fi
    ;;
  webkit)
    # The checksum-verified release download was started before checkout.
    for attempt in {1..160}; do
      [[ -s "$RUNNER_TEMP/qa-webkit-download" ]] && break
      sleep 0.25
    done
    cat "$RUNNER_TEMP/qa-webkit-download.log" || true
    node_home=$(find "$RUNNER_TOOL_CACHE/node" -mindepth 1 -maxdepth 1 -type d -name '22.*' 2>/dev/null | sort -V | tail -1 || true)
    if [[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]]; then
      node_bin=$(dirname "$(command -v node)")
    elif [[ -n "$node_home" && -x "$node_home/x64/bin/node" ]] && [[ "$("$node_home/x64/bin/node" -p 'process.versions.node.split(".")[0]')" == 22 ]]; then
      node_bin="$node_home/x64/bin"
    else
      docker_fallback
      exit 0
    fi
    if [[ "$(cat "$RUNNER_TEMP/qa-webkit-download" 2>/dev/null || true)" == ready ]] &&
       timeout --kill-after=2s 20s bash ci/webkit/native/register-libraries.sh "$RUNNER_TEMP/native-webkit"; then
      printf '%s\n' "$node_bin" > "$RUNNER_TEMP/qa-node-bin"
      echo "Native WebKit environment ready in $((SECONDS-started))s; smoke check still required"
      write_mode webkit-native-candidate
    else
      docker_fallback
    fi
    ;;
  *) write_mode failed; exit 1 ;;
esac
