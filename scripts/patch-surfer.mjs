// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Surfer 1.14.x calls `execa.sync("where.exe git.exe")` as a single command.
// Newer, patched cross-spawn releases deliberately quote that whole string, so
// Windows looks for an executable literally named "where.exe git.exe". Passing
// the executable and argument separately preserves Surfer's behavior while
// allowing the dependency audit to use the fixed cross-spawn release.
//
// This is a build-tool patch. It never ships in the browser.

import fs from "node:fs";
import path from "node:path";

const file = path.resolve(
  import.meta.dirname,
  "..",
  "node_modules",
  "@zen-browser",
  "surfer",
  "dist",
  "constants",
  "index.js"
);

if (!fs.existsSync(file)) {
  console.log("patch-surfer: Surfer is not installed; nothing to patch.");
  process.exit(0);
}

let source = fs.readFileSync(file, "utf8");
const original = source;
source = source.replaceAll(
  "execa_1.default.sync('where.exe git.exe')",
  "execa_1.default.sync('where.exe', ['git.exe'])"
);
source = source.replaceAll(
  "execa_1.default.sync('where.exe bash.exe')",
  "execa_1.default.sync('where.exe', ['bash.exe'])"
);

if (source === original) {
  console.log("patch-surfer: no unpatched calls found.");
} else {
  fs.writeFileSync(file, source);
  console.log("patch-surfer: patched Windows executable lookup.");
}
