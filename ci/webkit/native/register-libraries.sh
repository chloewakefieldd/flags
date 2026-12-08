#!/usr/bin/env bash
set -euo pipefail
bundle="$(realpath "$1")"
# The native browser wrapper may replace LD_LIBRARY_PATH. Register only the
# missing dependency libraries in a new, root-owned directory, rather than
# changing or replacing existing OS packages. This is an ephemeral CI host.
root=/opt/flags-webkit-runtime
sudo install -d -o root -g root -m 0755 "$root"
for directory in usr/lib lib usr/lib64 lib64; do
  if [[ -d "$bundle/$directory" ]]; then
    sudo install -d -o root -g root -m 0755 "$root/$directory"
    sudo cp -a "$bundle/$directory/." "$root/$directory/"
  fi
done
sudo chown -hR root:root "$root"
sudo chmod -R go-w "$root"
# Root-owned loader directories, never the writable extracted workspace.
for directory in usr/lib/x86_64-linux-gnu lib/x86_64-linux-gnu usr/lib lib usr/lib64 lib64; do
  if [[ -d "$root/$directory" ]]; then printf '%s\n' "$root/$directory"; fi
done | sudo tee /etc/ld.so.conf.d/zz-flags-webkit-runtime.conf >/dev/null
sudo ldconfig
echo 'Wayland library inventory:'
find "$bundle" -name 'libwayland-server.so*' -ls
ldconfig -p | grep 'libwayland-server.so.0'
# Check the actual WebKit executable and its subprocesses without relying on
# the Playwright wrapper to preserve any additional loader search path.
source "$(dirname "$0")/environment.sh" "$bundle"
missing=0
while IFS= read -r -d '' binary; do
  echo "Checking $binary"
  output=$(ldd "$binary" 2>&1) || { echo "$output"; missing=1; continue; }
  if grep -q 'not found' <<< "$output"; then
    grep 'not found' <<< "$output"
    missing=1
  fi
done < <(find "$PLAYWRIGHT_BROWSERS_PATH" -type f \( -name MiniBrowser -o -name WebKitWebProcess -o -name WebKitNetworkProcess -o -name WebKitGPUProcess \) -exec sh -c 'file -b "$1" | grep -q ELF' sh {} \; -print0)
test "$missing" = 0
