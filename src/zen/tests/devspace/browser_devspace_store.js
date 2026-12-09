/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

requestLongerTimeout(2);

const storeModule = ChromeUtils.importESModule(
  "resource:///modules/zen/devspace/DevSpaceStore.sys.mjs"
);

async function waitForDevSpace() {
  await TestUtils.waitForCondition(
    () => window.gDevSpace?.initialized,
    "DEVSPACE window controller should initialize",
    100,
    200
  );
  const store = storeModule.getDevSpaceStore();
  await store.init();
  return store;
}

add_task(async function test_dashboard_chrome_is_connected() {
  await waitForDevSpace();
  ok(gDevSpace.initialized, "DEVSPACE controller initialized");
  ok(
    document.getElementById("devspace-dashboard"),
    "Dashboard overlay exists in browser chrome"
  );
  ok(
    document.getElementById("devspace-sidebar-button"),
    "Project switcher button exists in the Zen sidebar"
  );

  await BrowserTestUtils.openNewForegroundTab(gBrowser, "about:newtab");
  await TestUtils.waitForCondition(
    () => !document.getElementById("devspace-dashboard").hidden,
    "Dashboard appears on a blank/new-tab surface",
    100,
    100
  );
  const resourceButton = document.querySelector(
    '#devspace-dashboard [data-action="add-resource"]'
  );
  ok(resourceButton, "Dashboard renders real resource actions");
  const currentName = document.getElementById("devspace-project-name");
  ok(currentName.textContent.trim(), "Dashboard renders the active project");
  gBrowser.removeCurrentTab();
});

add_task(async function test_project_workspace_mapping_and_resources() {
  const store = await waitForDevSpace();
  const workspace = gZenWorkspaces.getActiveWorkspace();
  ok(workspace, "There is an active Zen workspace");

  const project = store.getProjectByWorkspaceId(workspace.uuid);
  ok(project, "The active workspace has a DEVSPACE project");
  is(
    project.workspaceId,
    workspace.uuid,
    "The project references the native workspace UUID"
  );

  const resource = store.addResource(project.id, {
    name: "Local app",
    url: "localhost:5173/app",
    category: "local-development",
    pinned: true,
  });
  is(resource.url, "http://localhost:5173/app", "Local URL is normalized");
  ok(
    store
      .getResources(project.id)
      .some(item => item.id === resource.id && item.pinned),
    "The resource is persisted in memory"
  );

  const stored = store.getProject(project.id);
  ok(stored, "Project metadata remains readable");

  store.removeResource(project.id, resource.id);
  ok(
    !store.getResources(project.id).some(item => item.id === resource.id),
    "The resource can be removed"
  );
  await store.flush();
});

add_task(async function test_snapshot_capture_uses_sanitized_urls() {
  const store = await waitForDevSpace();
  const project = store.getProjectByWorkspaceId(
    gZenWorkspaces.getActiveWorkspace().uuid
  );
  const tab = gBrowser.addTab("http://127.0.0.1:9/devspace-snapshot", {
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    inBackground: true,
    skipAnimation: true,
  });
  tab.setAttribute("zen-workspace-id", project.workspaceId);
  await TestUtils.waitForCondition(
    () =>
      tab.linkedBrowser?.currentURI?.spec?.startsWith(
        "http://127.0.0.1:9/devspace-snapshot"
      ),
    "The test tab has a web URL before snapshotting"
  );

  const snapshot = gDevSpace.saveProjectSnapshot(project, "manual");
  ok(snapshot, "A snapshot is created from the current workspace");
  ok(
    snapshot.tabs.some(item =>
      item.url.startsWith("http://127.0.0.1:9/devspace-snapshot")
    ),
    "The snapshot contains the opened URL"
  );
  for (const item of snapshot.tabs) {
    ok(
      item.url.startsWith("http://") || item.url.startsWith("https://"),
      `Snapshot only stores web URLs: ${item.url}`
    );
    ok(
      !item.url.includes("access_token") && !item.url.includes("#"),
      "Snapshot strips authentication and fragment hints"
    );
  }

  store.removeSnapshot(snapshot.id);
  gBrowser.removeTab(tab);
  await store.flush();
});

add_task(async function test_missing_container_reference_is_repaired() {
  const store = await waitForDevSpace();
  const project = store.getProjectByWorkspaceId(
    gZenWorkspaces.getActiveWorkspace().uuid
  );
  const identities = store.getIdentities();
  if (!identities.length) {
    ok(
      true,
      "No containers are enabled in the test profile; repair is not applicable"
    );
    return;
  }
  const identity = identities[0];
  const resource = store.addResource(project.id, {
    name: "Identity test",
    url: "https://example.com/",
    identityId: identity.id,
  });
  const identitiesBefore = store.getIdentities();
  store.syncIdentities([]);
  const repaired = store.getResource(project.id, resource.id);
  is(
    repaired.identityId,
    null,
    "A removed identity is cleared from a resource"
  );
  store.syncIdentities(identitiesBefore);
  store.removeResource(project.id, resource.id);
  await store.flush();
});
