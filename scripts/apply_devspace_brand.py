# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Apply the DEVSPACE product name to upstream localization strings.

Run this after every upstream sync. It intentionally touches only display
strings in Fluent files, never message identifiers or browser-internal names.
The replacement is idempotent.
"""

from pathlib import Path
import re


ROOT = Path(__file__).resolve().parent.parent
TARGETS = sorted((ROOT / "locales").rglob("*.ftl"))


def main() -> int:
    changed = 0
    for path in TARGETS:
        original = path.read_text(encoding="utf-8")
        updated = re.sub(r"\bZen Browser\b", "DEVSPACE", original)
        updated = re.sub(r"\bZen\b", "DEVSPACE", updated)
        if updated != original:
            path.write_text(updated, encoding="utf-8", newline="")
            changed += 1
    print(f"Updated {changed} DEVSPACE Fluent file(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
