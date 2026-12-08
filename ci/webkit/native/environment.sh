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
scanner="$bundle/usr/lib/x86_64-linux-gnu/gstreamer1.0/gstreamer-1.0/gst-plugin-scanner"
if [[ -x "$scanner" ]]; then export GST_PLUGIN_SCANNER="$scanner"; fi
