#!/usr/bin/env bash
set -euo pipefail
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]]
(
  npm install --prefix "$RUNNER_TEMP/validation-tools" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund --prefer-offline typescript@5.9.3 playwright@1.55.0 &&
  node -e 'const root=process.env.RUNNER_TEMP+"/validation-tools/node_modules/";for(const [name,expected] of [["typescript","5.9.3"],["playwright","1.55.0"],["playwright-core","1.55.0"]])if(require(root+name+"/package.json").version!==expected)throw Error(name+" version mismatch")'
) > "$RUNNER_TEMP/validation-tools.log" 2>&1 & tools_pid=$!
npm ci --no-audit --no-fund --prefer-offline
npm test > "$RUNNER_TEMP/unit.log" 2>&1 & unit_pid=$!
status=0
if wait "$tools_pid"; then
  cat "$RUNNER_TEMP/validation-tools.log"
  node "$RUNNER_TEMP/validation-tools/node_modules/typescript/bin/tsc" --project tsconfig.json || status=1
else
  cat "$RUNNER_TEMP/validation-tools.log"
  status=1
fi
if ! wait "$unit_pid"; then status=1; fi
cat "$RUNNER_TEMP/unit.log"
exit "$status"
