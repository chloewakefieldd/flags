#!/usr/bin/env bash
set -euo pipefail

# Independent work shares only read-only source and the installed dependencies.
# The Playwright install uses a separate directory and cannot modify the build.
# Asset reporting stays after build so it can inspect dist.
npm run build > "$RUNNER_TEMP/build.log" 2>&1 & build_pid=$!
npm test > "$RUNNER_TEMP/unit.log" 2>&1 & unit_pid=$!
prefetch="$RUNNER_TEMP/build-prefetch"
prefetch_ready(){
  [[ "$(cat "$RUNNER_TEMP/build-prefetch-mode" 2>/dev/null || true)" == ready ]]
}
(
  if prefetch_ready && node -e 'if(require(process.argv[1]+"/node_modules/typescript/package.json").version!=="5.9.3")process.exit(1)' "$prefetch"; then
    node "$prefetch/node_modules/typescript/bin/tsc" --project tsconfig.json
  else
    npm exec --yes --package=typescript@5.9.3 -- tsc --project tsconfig.json
  fi
) > "$RUNNER_TEMP/typescript.log" 2>&1 & types_pid=$!
(
  (
    if prefetch_ready && node -e 'for(const name of ["playwright","playwright-core"])if(require(process.argv[1]+"/node_modules/"+name+"/package.json").version!=="1.55.0")process.exit(1)' "$prefetch"; then
      mkdir -p "$RUNNER_TEMP/qa-runtime/node_modules"
      cp -a "$prefetch/node_modules/playwright" "$prefetch/node_modules/playwright-core" "$RUNNER_TEMP/qa-runtime/node_modules/"
    else
      npm install --prefix "$RUNNER_TEMP/qa-runtime" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.55.0
    fi
  ) &&
  node -e 'for(const name of ["playwright","playwright-core"]){const version=require(process.env.RUNNER_TEMP+"/qa-runtime/node_modules/"+name+"/package.json").version;if(version!=="1.55.0")throw Error(name+" version mismatch: "+version)}'
) > "$RUNNER_TEMP/runtime.log" 2>&1 & runtime_pid=$!

status=0
collect() {
  local pid="$1" name="$2" log="$3"
  echo "::group::$name"
  if wait "$pid"; then
    cat "$log"
    echo "$name passed"
  else
    cat "$log"
    echo "::error::$name failed"
    status=1
  fi
  echo "::endgroup::"
}
collect "$build_pid" "Production build" "$RUNNER_TEMP/build.log"
collect "$unit_pid" "Unit tests" "$RUNNER_TEMP/unit.log"
collect "$types_pid" "Strict TypeScript core" "$RUNNER_TEMP/typescript.log"
collect "$runtime_pid" "Playwright runtime" "$RUNNER_TEMP/runtime.log"
if [[ "$status" != 0 ]]; then exit "$status"; fi
if [[ -f "$RUNNER_TEMP/build-prefetch.log" ]]; then cat "$RUNNER_TEMP/build-prefetch.log"; fi
npm run report:assets
mkdir -p qa-artifact
cp -a dist qa-artifact/dist
tar -C "$RUNNER_TEMP/qa-runtime" -cf qa-artifact/qa-runtime.tar node_modules/playwright node_modules/playwright-core
