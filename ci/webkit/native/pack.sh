#!/usr/bin/env bash
set -euo pipefail
image="$1"
output="$2"
work=$(mktemp -d)
cid=$(docker create "$image" sleep infinity)
cleanup(){ docker rm -f "$cid" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT
docker start "$cid" >/dev/null
# Compare installed packages on the actual Ubuntu runner against the verified
# image. Only ship files from packages absent on the host, not glibc or a
# complete root filesystem. Preserve package copyright files and both
# legacy /lib and merged /usr/lib package paths.
format='${db:Status-Abbrev}\t${Package}\n'
dpkg-query -W -f="$format" | awk '$1=="ii"{print $2}' | sort -u > "$work/host"
docker exec "$cid" dpkg-query -W -f="$format" | awk '$1=="ii"{print $2}' | sort -u > "$work/image"
comm -13 "$work/host" "$work/image" > "$work/missing"
cat "$work/missing"
docker cp "$work/missing" "$cid:/tmp/flags-missing-packages"
docker exec "$cid" bash -euo pipefail -c '
  {
    while IFS= read -r package; do
      dpkg-query -L "$package" | while IFS= read -r path; do
        case "$path" in
          /lib/*|/lib64/*|/usr/lib/*|/usr/lib64/*|/usr/share/*|/usr/bin/*|/etc/*)
            if [[ -L "$path" || -f "$path" ]]; then printf "%s\0" "${path#/}"; fi ;;
        esac
      done
    done < /tmp/flags-missing-packages
    # Include generated schema caches and EGL vendor metadata, which are
    # not necessarily listed by dpkg-query (post-install generated files).
    for dir in /usr/share/glib-2.0/schemas /usr/share/glvnd/egl_vendor.d; do
      if [[ -d "$dir" ]]; then
        find "$dir" \( -type f -o -type l \) -printf "%p\0" | while IFS= read -r -d "" path; do
          printf "%s\0" "${path#/}"
        done
      fi
    done
    find /ms-playwright -printf "%P\0" | while IFS= read -r -d "" path; do
      printf "%s\0" "ms-playwright${path:+/$path}"
    done
  } | sort -zu > /tmp/flags-archive-paths
  tar -C / --null --no-recursion -T /tmp/flags-archive-paths -cf -
' | zstd -T0 -3 -q -o "$output"
ls -lh "$output"
test "$(stat -c%s "$output")" -lt 2147483648
