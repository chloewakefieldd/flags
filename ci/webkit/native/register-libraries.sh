#!/usr/bin/env bash
set -euo pipefail
bundle="$(realpath "$1")"
# The native browser wrapper may replace LD_LIBRARY_PATH. Register only the
# missing dependency libraries in a new, root-owned directory, rather than
# changing or replacing existing OS packages. This is an ephemeral CI host.
root=/opt/flags-webkit-runtime
# One root invocation avoids repeated sudo setup. Keep the verified library
# tree root-owned, never register the runner-writable extraction directory.
sudo bash -euo pipefail -s -- "$bundle" "$root" <<'REGISTER'
bundle="$1"
root="$2"
stage=$(date +%s%3N)
install -d -o root -g root -m 0755 "$root"
for directory in usr/lib lib usr/lib64 lib64; do
  if [[ -d "$bundle/$directory" ]]; then
    install -d -o root -g root -m 0755 "$root/$directory"
    cp -a --no-preserve=ownership "$bundle/$directory/." "$root/$directory/"
  fi
done
chown -hR root:root "$root"
chmod -R go-w "$root"
echo "Root-owned library copy: $(( $(date +%s%3N) - stage ))ms"
stage=$(date +%s%3N)
for directory in usr/lib/x86_64-linux-gnu lib/x86_64-linux-gnu usr/lib lib usr/lib64 lib64; do
  if [[ -d "$root/$directory" ]]; then printf '%s\n' "$root/$directory"; fi
  if [[ "$directory" == usr/lib/x86_64-linux-gnu && -d "$root/$directory" ]]; then
    find "$root/$directory" -type f \( -name 'libpxbackend-*.so*' -o -name 'libpulsecommon-*.so*' -o -name 'libblas.so.*' -o -name 'liblapack.so.*' \) -printf '%h\n' | sort -u
  fi
done > /etc/ld.so.conf.d/zz-flags-webkit-runtime.conf
ldconfig
echo "Loader cache refresh: $(( $(date +%s%3N) - stage ))ms"
REGISTER
# Real smoke test remains mandatory; verbose ldd is for investigations.
if [[ "${QA_WEBKIT_DIAGNOSTICS:-1}" == 0 ]]; then
  exit 0
fi
echo 'Wayland library inventory:'
find "$bundle" -name 'libwayland-server.so*' -ls
ldconfig -p | grep 'libwayland-server.so.0'
# The browser has separate GTK and WPE library trees. Check each executable
# with its own bundled libraries, never mix the two variants in one loader
# path. The real Playwright launch remains the authoritative validation.
source "$(dirname "$0")/environment.sh" "$bundle"
echo 'WebKit launch wrapper:'
while IFS= read -r -d '' wrapper; do
  echo "$wrapper"
  sed -n '1,180p' "$wrapper"
done < <(find "$PLAYWRIGHT_BROWSERS_PATH" -name pw_run.sh -type f -print0)
missing=0
checked=0
while IFS= read -r -d '' binary; do
  ((checked+=1))
  variant="$(dirname "$(dirname "$binary")")"
  case "$variant" in
    */minibrowser-wpe|*/minibrowser-gtk) ;;
    *) variant="$(dirname "$binary")" ;;
  esac
  bundled="$(find "$variant" \( -type f -o -type l \) -name '*.so*' -printf '%h\n' | sort -u | paste -sd: -)"
  echo "Checking $binary with bundled directories: $bundled"
  output=$(LD_LIBRARY_PATH="$bundled:$LD_LIBRARY_PATH" ldd "$binary" 2>&1) || { echo "$output"; missing=1; continue; }
  if grep -q 'not found' <<< "$output"; then
    grep 'not found' <<< "$output"
    missing=1
  fi
done < <(find "$PLAYWRIGHT_BROWSERS_PATH" -type f \( -name MiniBrowser -o -name WebKitWebProcess -o -name WebKitNetworkProcess -o -name WebKitGPUProcess \) -exec sh -c 'file -b "$1" | grep -q ELF' sh {} \; -print0)
test "$checked" -gt 0
if [[ "$missing" != 0 ]]; then
  echo "::warning::Standalone dependency inspection reported unresolved libraries; testing the actual Playwright launch wrapper next."
fi
# Standalone ldd cannot perfectly reproduce the launch wrapper's environment.
# Do not reject a viable runtime on a diagnostic false positive, or waive the
# mandatory real browser smoke test and every production QA assertion.
