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
    # Prepare a separate pinned smoke-test client concurrently with the
    # archive download and library registration. Never touch the QA artifact.
    node_home=$(find "$RUNNER_TOOL_CACHE/node" -mindepth 1 -maxdepth 1 -type d -name '22.*' 2>/dev/null | sort -V | tail -1 || true)
    if [[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]]; then
      node_bin=$(dirname "$(command -v node)")
    elif [[ -n "$node_home" && -x "$node_home/x64/bin/node" ]] && [[ "$("$node_home/x64/bin/node" -p 'process.versions.node.split(".")[0]')" == 22 ]]; then
      node_bin="$node_home/x64/bin"
    else
      docker_fallback
      exit 0
    fi
    export PATH="$node_bin:$PATH"
    client="$RUNNER_TEMP/webkit-smoke-client"
    (
      export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
      timeout --kill-after=2s 20s npm install --prefix "$client" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.55.0 &&
      node -e 'for(const name of ["playwright","playwright-core"]){if(require(process.argv[1]+"/node_modules/"+name+"/package.json").version!=="1.55.0")throw Error(name+" version mismatch")}' "$client" &&
      cp ci/webkit/native/smoke.mjs "$client/smoke.mjs"
    ) > "$RUNNER_TEMP/qa-webkit-client.log" 2>&1 &
    client_pid=$!
    for attempt in {1..160}; do
      [[ -s "$RUNNER_TEMP/qa-webkit-download" ]] && break
      sleep 0.25
    done
    cat "$RUNNER_TEMP/qa-webkit-download.log" || true
    registered=false
    if [[ "$(cat "$RUNNER_TEMP/qa-webkit-download" 2>/dev/null || true)" == ready ]] &&
       timeout --kill-after=2s 20s bash ci/webkit/native/register-libraries.sh "$RUNNER_TEMP/native-webkit"; then
      registered=true
    fi
    client_ready=false
    if wait "$client_pid"; then client_ready=true; fi
    cat "$RUNNER_TEMP/qa-webkit-client.log"
    if [[ "$registered" == true && "$client_ready" == true ]] &&
       timeout --kill-after=2s 20s bash -euo pipefail -c '
         source ci/webkit/native/environment.sh "$RUNNER_TEMP/native-webkit"
         node "$RUNNER_TEMP/webkit-smoke-client/smoke.mjs"
       '; then
      printf '%s\n' "$node_bin" > "$RUNNER_TEMP/qa-node-bin"
      echo "Native WebKit environment and smoke test ready in $((SECONDS-started))s"
      write_mode webkit-native
    else
      docker_fallback
    fi
    ;;
  *) write_mode failed; exit 1 ;;
esac
