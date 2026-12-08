#!/usr/bin/env bash
# Source after extracting a verified archive. The loader registration is
# separate, in a root-owned directory on a disposable GitHub runner.
# The bundle contains only package files absent on the reference runner.
bundle="$1"
export PLAYWRIGHT_BROWSERS_PATH="$bundle/ms-playwright"
export LD_LIBRARY_PATH="$bundle/usr/lib/x86_64-linux-gnu:$bundle/lib/x86_64-linux-gnu:$bundle/usr/lib:$bundle/lib:$bundle/usr/lib64:$bundle/lib64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export GST_PLUGIN_PATH_1_0="$bundle/usr/lib/x86_64-linux-gnu/gstreamer-1.0${GST_PLUGIN_PATH_1_0:+:$GST_PLUGIN_PATH_1_0}"
export GIO_EXTRA_MODULES="$bundle/usr/lib/x86_64-linux-gnu/gio/modules${GIO_EXTRA_MODULES:+:$GIO_EXTRA_MODULES}"
export XDG_DATA_DIRS="$bundle/usr/share:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
export PATH="$bundle/usr/bin:$PATH"
# The disposable host may lack the source image's generated configuration.
schemas="$bundle/usr/share/glib-2.0/schemas"
if [[ -f "$schemas/gschemas.compiled" ]]; then export GSETTINGS_SCHEMA_DIR="$schemas"; fi
export GSETTINGS_BACKEND=memory
# Mesa's vendor manifests normally live in /usr/share. Point GLVND at the
# extracted metadata and prefer software rendering on GPU-less CI hosts.
vendor="$bundle/usr/share/glvnd/egl_vendor.d/50_mesa.json"
if [[ -f "$vendor" ]]; then export __EGL_VENDOR_LIBRARY_FILENAMES="$vendor"; fi
export LIBGL_ALWAYS_SOFTWARE=1
export EGL_PLATFORM=surfaceless
export LIBGL_DRIVERS_PATH="$bundle/usr/lib/x86_64-linux-gnu/dri:$bundle/lib/x86_64-linux-gnu/dri:/usr/lib/x86_64-linux-gnu/dri"
export LD_LIBRARY_PATH="$LD_LIBRARY_PATH:$bundle/usr/lib/x86_64-linux-gnu/pulseaudio:$bundle/usr/lib/x86_64-linux-gnu/blas:$bundle/usr/lib/x86_64-linux-gnu/lapack:$bundle/usr/lib/x86_64-linux-gnu/libproxy:$bundle/usr/lib/x86_64-linux-gnu/libproxy/0.5.4"
# Discover versioned private library directories without hardcoding versions.
private_dirs="$(find "$bundle/usr/lib/x86_64-linux-gnu" -type f \( -name 'libpxbackend-*.so*' -o -name 'libpulsecommon-*.so*' -o -name 'libblas.so.*' -o -name 'liblapack.so.*' \) -printf '%h\n' | sort -u | paste -sd: -)"
if [[ -n "$private_dirs" ]]; then export LD_LIBRARY_PATH="$LD_LIBRARY_PATH:$private_dirs"; fi
if [[ -z "${XDG_RUNTIME_DIR:-}" || ! -d "$XDG_RUNTIME_DIR" ]]; then
  export XDG_RUNTIME_DIR="$RUNNER_TEMP/flags-webkit-xdg"
  mkdir -p "$XDG_RUNTIME_DIR"
  chmod 700 "$XDG_RUNTIME_DIR"
fi
scanner="$bundle/usr/lib/x86_64-linux-gnu/gstreamer1.0/gstreamer-1.0/gst-plugin-scanner"
if [[ -x "$scanner" ]]; then export GST_PLUGIN_SCANNER="$scanner"; fi
