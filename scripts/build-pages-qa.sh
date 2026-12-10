#!/usr/bin/env bash
set -euo pipefail
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]]
work="$RUNNER_TEMP/build-dependencies"
if [[ "$(cat "$RUNNER_TEMP/build-dependency-mode" 2>/dev/null || true)" == ready ]] &&
   cmp -s package.json "$work/package.json" &&
   cmp -s package-lock.json "$work/package-lock.json" &&
   [[ -d "$work/node_modules" ]]; then
  mv "$work/node_modules" node_modules
  echo "Reused npm ci dependencies for byte-identical manifests"
else
  npm ci --no-audit --no-fund --prefer-offline
fi
npm run build
npm run report:assets
# The canonical output is fingerprinted for comparison with QA builds.
test -f dist/index.html
