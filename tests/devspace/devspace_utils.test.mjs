/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Run with: npm run test:devspace
// This file is excluded from the browser mochitest manifest. It tests the pure
// validation and normalization layer without requiring a Gecko build.

import assert from "node:assert/strict";
import test from "node:test";

import {
  groupDuplicateTabs,
  normalizeState,
  sanitizeSnapshotUrl,
  sortResources,
  validateResourceUrl,
} from "../../src/zen/devspace/DevSpaceUtils.sys.mjs";

test("accepts ordinary HTTPS resources", () => {
  assert.deepEqual(validateResourceUrl(" https://github.com/zen-browser "), {
    ok: true,
    url: "https://github.com/zen-browser",
  });
});

test("prefixes local development addresses with http", () => {
  assert.deepEqual(validateResourceUrl("localhost:3000/app"), {
    ok: true,
    url: "http://localhost:3000/app",
  });
  assert.deepEqual(validateResourceUrl("127.0.0.1:5173"), {
    ok: true,
    url: "http://127.0.0.1:5173/",
  });
});

test("does not silently turn arbitrary bare domains into HTTP URLs", () => {
  assert.equal(validateResourceUrl("example.com").ok, false);
  assert.equal(validateResourceUrl("intranet/app").ok, false);
});

test("rejects non-web and script schemes", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,<h1>hi</h1>",
    "file:///C:/secrets.txt",
    "about:config",
    "vbscript:msgbox(1)",
  ]) {
    assert.equal(validateResourceUrl(url).ok, false, url);
  }
});

test("rejects credentials and access tokens in resource URLs", () => {
  assert.equal(
    validateResourceUrl("https://user:pass@example.com/private").ok,
    false
  );
  assert.equal(
    validateResourceUrl("https://example.com/callback?access_token=secret").ok,
    false
  );
  assert.equal(
    validateResourceUrl("https://example.com/#access_token=secret").ok,
    false
  );
});

test("snapshot sanitization removes query credentials, fragments and internal pages", () => {
  assert.equal(
    sanitizeSnapshotUrl(
      "https://example.com/callback?code=secret&state=ok#access_token=secret"
    ),
    "https://example.com/callback?state=ok"
  );
  assert.equal(sanitizeSnapshotUrl("about:newtab"), null);
  assert.equal(sanitizeSnapshotUrl("javascript:alert(1)"), null);
});

test("normalization drops unsafe resources and dangling references", () => {
  const { state, dropped } = normalizeState({
    schemaVersion: 1,
    projects: [
      {
        id: "project-a",
        name: "Aurel",
        workspaceId: "workspace-a",
        defaultIdentityId: "missing-identity",
      },
      {
        id: "project-b",
        name: "Duplicate workspace",
        workspaceId: "workspace-a",
      },
    ],
    identities: [
      {
        id: "identity-a",
        containerId: 4,
        name: "Client",
        icon: "briefcase",
        color: "blue",
      },
    ],
    resources: [
      {
        id: "safe",
        projectId: "project-a",
        name: "Docs",
        url: "https://example.com/docs",
        category: "documentation",
        pinned: true,
      },
      {
        id: "unsafe",
        projectId: "project-a",
        name: "Bad",
        url: "javascript:alert(1)",
        category: "other",
      },
      {
        id: "dangling",
        projectId: "missing-project",
        name: "Bad project",
        url: "https://example.com/",
        category: "other",
      },
    ],
  });
  assert.equal(state.projects.length, 2);
  assert.equal(state.projects[1].workspaceId, null);
  assert.equal(state.projects[0].defaultIdentityId, null);
  assert.equal(state.resources.length, 1);
  assert.equal(state.resources[0].id, "safe");
  assert.equal(dropped.resources, 2);
});

test("pinned resources sort before unpinned resources", () => {
  const sorted = sortResources([
    { name: "B", pinned: false, sortOrder: 0 },
    { name: "A", pinned: true, sortOrder: 1 },
    { name: "C", pinned: false, sortOrder: 2 },
  ]);
  assert.deepEqual(
    sorted.map(item => item.name),
    ["A", "B", "C"]
  );
});

test("duplicate tab detection ignores URL fragments", () => {
  const groups = groupDuplicateTabs([
    { tab: 1, url: "https://example.com/a#one" },
    { tab: 2, url: "https://example.com/a#two" },
    { tab: 3, url: "https://example.com/b" },
    { tab: 4, url: "about:blank" },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 2);
});

test("duplicate tab detection keeps different identities separate", () => {
  const groups = groupDuplicateTabs([
    { tab: 1, url: "https://example.com/a", userContextId: 1 },
    { tab: 2, url: "https://example.com/a", userContextId: 2 },
    { tab: 3, url: "https://example.com/a", userContextId: 1 },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 2);
  assert.equal(groups[0][0].userContextId, 1);
});
