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

  await BrowserTestUtils.openNewForegroundTab(gBrowser, "about:blank");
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

add_task(async function test_state_export_import_and_resource_ordering() {
  const store = await waitForDevSpace();
  const project = store.getProjectByWorkspaceId(
    gZenWorkspaces.getActiveWorkspace().uuid
  );
  const first = store.addResource(project.id, {
    name: "Order A",
    url: "https://example.com/order-a",
    category: "other",
  });
  const second = store.addResource(project.id, {
    name: "Order B",
    url: "https://example.com/order-b",
    category: "other",
  });
  const reordered = store.reorderResources(project.id, [second.id, first.id]);
  is(reordered[0].id, second.id, "Resource ordering is persisted");
  const exported = store.exportState();
  is(exported.format, "devspace-state", "Export identifies its format");
  is(exported.schemaVersion, 2, "Export carries the current schema version");
  const counts = await store.importState(exported);
  is(counts.projects, store.getProjects().length, "Import restores projects");
  const parked = store.parkTab(project.id, {
    url: "https://example.com/parked",
    title: "Parked test",
    pinned: false,
    userContextId: 0,
  });
  ok(parked?.id, "Parked tab can be persisted");
  is(
    store.getParkedTabs(project.id).some(item => item.id === parked.id),
    true,
    "Parked tab survives a store read"
  );
  store.removeParkedTab(parked.id);
  store.removeResource(project.id, first.id);
  store.removeResource(project.id, second.id);
  await store.flush();
});

add_task(async function test_recovery_markers_round_trip() {
  const store = await waitForDevSpace();
  const recovery = store.getRecoveryInfo();
  ok(recovery.lastStartupAt, "Startup marker is written");
  is(recovery.lastShutdownClean, false, "Session starts unclean");
  store.markCleanShutdown();
  await store.flush();
  is(
    store.getRecoveryInfo().lastShutdownClean,
    true,
    "Clean shutdown marker is persisted"
  );
});

add_task(async function test_native_unload_api_marks_tab_pending() {
  const principal = Services.scriptSecurityManager.getSystemPrincipal();
  const tab = gBrowser.addTab("data:text/html,devspace-unload-test", {
    triggeringPrincipal: principal,
    inBackground: true,
    skipAnimation: true,
  });
  try {
    ok(
      typeof gBrowser.explicitUnloadTabs === "function",
      "The native explicit unload API is available"
    );
    await gBrowser.explicitUnloadTabs([tab]);
    await TestUtils.waitForCondition(
      () => tab.hasAttribute("pending"),
      "The tab enters the native unloaded state"
    );
    ok(tab.hasAttribute("pending"), "Unloaded tab is marked pending");
  } finally {
    gBrowser.removeTab(tab, { animate: false });
  }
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

add_task(async function test_ai_surface_is_mounted() {
  await waitForDevSpace();
  const root = document.getElementById("devspace-ai-root");
  ok(root, "AI panel root is mounted in browser chrome");
  ok(root.hidden, "AI panel starts closed");
  ok(gDevSpace.ai, "AI controller is available on the window");
  ok(
    document.querySelector('[data-action="toggle-ai"]'),
    "AI action is present in the dashboard top bar"
  );
  ok(
    document.getElementById("devspace-ai-sidebar-button"),
    "AI action is present in the Zen sidebar"
  );
  ok(root.querySelector("#devspace-ai-input"), "AI composer input is mounted");
  ok(
    root.querySelector("#devspace-ai-engine-select"),
    "AI provider picker is mounted"
  );
  ok(root.querySelector("#devspace-ai-model"), "AI model field is mounted");
  ok(root.querySelector("#devspace-ai-mode"), "AI approval mode is mounted");
  ok(root.querySelector("#devspace-ai-status"), "AI status pill is mounted");
  ok(
    root.querySelector('[data-ai-action="toggle-menu"]'),
    "AI menu button is mounted"
  );
  ok(root.querySelector("#devspace-ai-menu")?.hidden, "AI menu starts closed");
});
