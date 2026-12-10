#!/usr/bin/env bash
set -euo pipefail
# Only fall back on environment setup failure, never on a QA assertion.
started=$SECONDS
write_mode() {
  printf '%s\n' "$1" > "$RUNNER_TEMP/qa-browser-mode.tmp"
  mv "$RUNNER_TEMP/qa-browser-mode.tmp" "$RUNNER_TEMP/qa-browser-mode"
}
docker_fallback() {
  if [[ "${QA_NATIVE_ONLY:-0}" == 1 ]]; then
    echo "Native preparation unavailable; caller will select its fallback"
    write_mode failed
    return 1
  fi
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
    elapsed(){ echo "$1: $(( $(date +%s%3N) - stage ))ms"; }
    stage=$(date +%s%3N)
    if [[ -s "$RUNNER_TEMP/qa-prefetch-node" ]]; then
      node_bin=$(cat "$RUNNER_TEMP/qa-prefetch-node")
    else
      node_bin=""
      for candidate in "$RUNNER_TOOL_CACHE"/node/22.*/x64/bin; do
        [[ -x "$candidate/node" ]] && node_bin="$candidate"
      done
      if [[ -z "$node_bin" ]]; then node_bin=$(dirname "$(command -v node)"); fi
    fi
    if [[ ! -x "$node_bin/node" ]] || [[ "$("$node_bin/node" -p 'process.versions.node.split(".")[0]')" != 22 ]]; then
      docker_fallback
      exit 0
    fi
    export PATH="$node_bin:$PATH"
    elapsed 'Node selection'
    client="$RUNNER_TEMP/webkit-smoke-client"
    (
      stage=$(date +%s%3N)
      export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
      (
        # Early, isolated npm install uses the same pinned client; never
        # wait indefinitely for a failed prefetch or reuse partial files.
        for attempt in {1..80}; do
          [[ -s "$RUNNER_TEMP/qa-prefetch-client" ]] && break
          sleep 0.1
        done
        if [[ "$(cat "$RUNNER_TEMP/qa-prefetch-client" 2>/dev/null || true)" == ready ]]; then
          mkdir -p "$client"
          cp -a "$RUNNER_TEMP/qa-prefetch-client-files/node_modules" "$client/"
          exit 0
        fi
        if [[ -n "${WEBKIT_CLIENT_URL:-}" && -n "${WEBKIT_CLIENT_SHA256:-}" ]]; then
          mkdir -p "$client"
          if curl --fail --location --silent --show-error --max-time 10 "$WEBKIT_CLIENT_URL" -o "$RUNNER_TEMP/webkit-client.tar.gz" &&
             printf '%s  %s\n' "$WEBKIT_CLIENT_SHA256" "$RUNNER_TEMP/webkit-client.tar.gz" | sha256sum -c - &&
             tar -xzf "$RUNNER_TEMP/webkit-client.tar.gz" -C "$client"; then
            exit 0
          fi
          rm -rf "$client"
        fi
        # A timed-out early download may still own its directory.
        # Install independently and move only a complete package into place.
        fallback_client="$RUNNER_TEMP/webkit-client-fallback"
        timeout --kill-after=2s 20s npm install --prefix "$fallback_client" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund --prefer-offline playwright@1.55.0 &&
        mkdir -p "$client" &&
        cp -a "$fallback_client/node_modules" "$client/"
      ) &&
      node -e 'if(require(process.argv[1]+"/node_modules/playwright-core/package.json").version!=="1.55.0")throw Error("Playwright core version mismatch")' "$client" &&
      cp tests/webkit-preflight.mjs tests/qa-browser.mjs "$client/" &&
      elapsed 'Pinned preflight client'
    ) > "$RUNNER_TEMP/qa-webkit-client.log" 2>&1 &
    client_pid=$!
    stage=$(date +%s%3N)
    for attempt in {1..160}; do
      [[ -s "$RUNNER_TEMP/qa-webkit-download" ]] && break
      sleep 0.25
    done
    cat "$RUNNER_TEMP/qa-webkit-download.log" || true
    elapsed 'Wait for verified archive'
    archive_ready=false
    local_loader=false
    stage=$(date +%s%3N)
    if [[ "$(cat "$RUNNER_TEMP/qa-webkit-download" 2>/dev/null || true)" == ready ]]; then
      archive_ready=true
      if python3 ci/webkit/native/local-loader.py "$RUNNER_TEMP/native-webkit" prepare; then
        local_loader=true
      else
        python3 ci/webkit/native/local-loader.py "$RUNNER_TEMP/native-webkit" restore || true
      fi
    fi
    elapsed 'Local loader preparation'
    client_ready=false
    if wait "$client_pid"; then client_ready=true; fi
    cat "$RUNNER_TEMP/qa-webkit-client.log"
    start_preflight() {
      stage=$(date +%s%3N)
      rm -f "$RUNNER_TEMP/qa-webkit-endpoint" "$RUNNER_TEMP/qa-webkit-finished" "$RUNNER_TEMP/qa-webkit-stop"
      (
        set -euo pipefail
        source ci/webkit/native/environment.sh "$RUNNER_TEMP/native-webkit"
        exec node "$client/webkit-preflight.mjs"
      ) > "$RUNNER_TEMP/qa-webkit-server.log" 2>&1 </dev/null &
      preflight_pid=$!
      printf '%s\n' "$preflight_pid" > "$RUNNER_TEMP/qa-webkit-pid"
      for attempt in {1..100}; do
        [[ -s "$RUNNER_TEMP/qa-webkit-endpoint" ]] && break
        [[ -s "$RUNNER_TEMP/qa-webkit-finished" ]] && break
        kill -0 "$preflight_pid" 2>/dev/null || break
        sleep 0.2
      done
      cat "$RUNNER_TEMP/qa-webkit-server.log"
      elapsed 'Preflight launch and rendering'
      if [[ -s "$RUNNER_TEMP/qa-webkit-endpoint" ]] &&
         [[ ! -s "$RUNNER_TEMP/qa-webkit-finished" ]] &&
         kill -0 "$preflight_pid" 2>/dev/null; then
        return 0
      fi
      touch "$RUNNER_TEMP/qa-webkit-stop"
      if kill -0 "$preflight_pid" 2>/dev/null; then
        kill "$preflight_pid" 2>/dev/null || true
        for attempt in {1..40}; do
          kill -0 "$preflight_pid" 2>/dev/null || break
          sleep 0.2
        done
        kill -KILL "$preflight_pid" 2>/dev/null || true
      fi
      wait "$preflight_pid" || true
      return 1
    }
    select_native() {
      printf '%s\n' "$node_bin" > "$RUNNER_TEMP/qa-node-bin"
      echo "Native WebKit environment and smoke test ready in $((SECONDS-started))s ($1)"
      write_mode webkit-native
    }
    if [[ "$archive_ready" == true && "$client_ready" == true ]]; then
      if [[ "$local_loader" == true ]] && start_preflight; then
        select_native local-loader
        exit 0
      fi
      # Retry only setup, not QA. Restore original verified wrappers before
      # using the proven registration path and repeating all smoke checks.
      if python3 ci/webkit/native/local-loader.py "$RUNNER_TEMP/native-webkit" restore; then
        stage=$(date +%s%3N)
        if QA_WEBKIT_DIAGNOSTICS=0 timeout --kill-after=2s 20s bash ci/webkit/native/register-libraries.sh "$RUNNER_TEMP/native-webkit"; then
          elapsed 'Register libraries'
          if start_preflight; then
            select_native registered-loader
            exit 0
          fi
        fi
      fi
    fi
    docker_fallback
    ;;
  *) write_mode failed; exit 1 ;;
esac
