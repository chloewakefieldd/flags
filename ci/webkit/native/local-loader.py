#!/usr/bin/env python3
"""Preserve the pinned browser wrapper's library paths and append the
inherited dependency bundle. Never modify the actual browser binaries."""
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1])
action = sys.argv[2]
wrappers = sorted(root.glob("ms-playwright/webkit-*/minibrowser-*/MiniBrowser"))
if action == "restore":
    for wrapper in wrappers:
        backup = wrapper.with_name("MiniBrowser.flags-original")
        if backup.exists():
            backup.replace(wrapper)
    sys.exit(0)
if len(wrappers) != 2:
    raise SystemExit("Expected exactly two pinned MiniBrowser wrappers")
if action != "prepare":
    raise SystemExit("Unknown action")
# Match only a single standalone, quoted export in each shell wrapper.
# Unknown upstream layouts fall back to the verified loader registration.
updates = []
pattern = re.compile(r'^([ \t]*export[ \t]+LD_LIBRARY_PATH=)(["\x27])([^\r\n]*?)\2([ \t]*)(\r?)$', re.M)
for wrapper in wrappers:
    original = wrapper.read_text()
    if not original.startswith("#!") or "LD_LIBRARY_PATH" not in original:
        raise SystemExit("Unexpected MiniBrowser wrapper")
    matches = list(pattern.finditer(original))
    if len(matches) != 1:
        raise SystemExit("Unrecognised library export: " + str(wrapper))
    m = matches[0]
    if m[2] != '"':
        raise SystemExit("Unexpected quoting in library export")
    if "$LD_LIBRARY_PATH" in m[3] or "$"+"{LD_LIBRARY_PATH" in m[3]:
        # Already preserves inherited paths.
        modified = original
    else:
        modified = original[:m.start()] + m[1] + '"' + m[3] + ':' + '$' + '{LD_LIBRARY_PATH:-}"' + m[4] + m[5] + original[m.end():]
    updates.append((wrapper, original, modified))
for wrapper, original, modified in updates:
    backup = wrapper.with_name("MiniBrowser.flags-original")
    if backup.exists():
        raise SystemExit("Unexpected existing backup")
    backup.write_text(original)
    backup.chmod(wrapper.stat().st_mode & 0o777)
    wrapper.write_text(modified)
    print("Prepared local loader wrapper:", wrapper)
