/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

requestLongerTimeout(2);

const storeModule = ChromeUtils.importESModule(
  "resource:///modules/zen/devspace/DevSpaceStore.sys.mjs"
);
const utilsModule = ChromeUtils.importESModule(
  "resource:///modules/zen/devspace/DevSpaceUtils.sys.mjs"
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
  const aiToggle = document.getElementById("devspace-ai-toggle");
  ok(aiToggle, "The dashboard AI toggle is mounted");
  is(
    aiToggle.getAttribute("aria-pressed"),
    "false",
    "The AI toggle starts unpressed"
  );
  const aiEmpty = root.querySelector("#devspace-ai-empty");
  const aiTranscript = root.querySelector("#devspace-ai-transcript");
  ok(aiEmpty && !aiEmpty.hidden, "The AI welcome block is visible");
  ok(
    aiTranscript?.hidden,
    "The empty transcript does not consume the welcome space"
  );
  is(
    getComputedStyle(aiEmpty).justifyContent,
    "center",
    "The AI welcome block is vertically centered"
  );
  ok(root.querySelector("#devspace-ai-menu")?.hidden, "AI menu starts closed");
  const box = document.getElementById("devspace-ai-box");
  const splitter = document.getElementById("devspace-ai-splitter");
  ok(box, "Native AI sidebar box is mounted");
  ok(splitter, "Native AI sidebar splitter is mounted");
  ok(
    document.getElementById("devspace-ai-host"),
    "Native AI sidebar host is mounted"
  );
  ok(
    box.classList.contains("is-collapsed"),
    "Native AI sidebar starts collapsed"
  );
  ok(splitter.collapsed, "Native AI splitter starts collapsed");
  if (!box.classList.contains("is-fullscreen")) {
    is(
      getComputedStyle(box).borderTopRightRadius,
      "20px",
      "The docked AI pane uses the page corner radius"
    );
  }
  const dashboard = document.getElementById("devspace-dashboard");
  is(
    getComputedStyle(dashboard).borderRadius,
    "20px",
    "The dashboard page view uses a 20 px radius"
  );
  const browserContainer = document.querySelector(
    "#tabbrowser-tabpanels .browserSidebarContainer"
  );
  ok(browserContainer, "The webpage view container is mounted");
  if (browserContainer) {
    is(
      getComputedStyle(browserContainer).borderRadius,
      "20px",
      "The webpage view uses a 20 px radius"
    );
  }
  const aiHeader = root.querySelector(".devspace-ai-header");
  is(
    getComputedStyle(aiHeader).paddingTop,
    "22px",
    "The docked AI header clears the browser window controls"
  );
  is(
    getComputedStyle(aiHeader).minHeight,
    "86px",
    "The docked AI header matches the browser titlebar inset"
  );
  is(
    getComputedStyle(document.querySelector(".devspace-topbar")).height,
    "86px",
    "The dashboard top bar shares the titlebar inset"
  );
  is(
    getComputedStyle(root.querySelector(".devspace-ai-composer")).borderRadius,
    "14px",
    "The AI composer uses the shared card radius"
  );
  is(
    getComputedStyle(root.querySelector(".devspace-ai-status-pill"))
      .borderRadius,
    "999px",
    "Only the semantic AI status pill stays pill-shaped"
  );
  if (!box.classList.contains("is-fullscreen")) {
    is(
      box.parentElement?.id,
      "zen-tabbox-wrapper",
      "The docked AI sidebar sits below the browser top bar"
    );
  }
});

add_task(async function test_ai_settings_surface_is_wired() {
  await waitForDevSpace();
  const root = document.getElementById("devspace-ai-root");
  const settingsView = root.querySelector('[data-ai-view="settings"]');
  ok(settingsView, "AI settings view is mounted");
  for (const id of [
    "devspace-ai-settings-engine",
    "devspace-ai-provider-detail",
    "devspace-ai-provider-path",
    "devspace-ai-settings-model",
    "devspace-ai-settings-reasoning",
    "devspace-ai-limit-maxToolCalls",
    "devspace-ai-limit-taskTimeoutMinutes",
    "devspace-ai-limit-maxModelTurns",
    "devspace-ai-limit-batchMaxSteps",
    "devspace-ai-limit-parallelReadUrls",
    "devspace-ai-limit-parallelReadConcurrency",
    "devspace-ai-custom-engines",
  ]) {
    ok(document.getElementById(id), `AI settings field ${id} is mounted`);
  }
  ok(
    root.querySelector('.devspace-ai-menu [data-ai-view-target="settings"]'),
    "AI settings is reachable from the menu"
  );
  const original = { ...gDevSpace.ai.settings.limits };
  is(original.maxToolCalls, 80, "The tool-call limit is no longer hidden");
  is(original.taskTimeoutMinutes, 15, "The task timeout is configurable");
  gDevSpace.ai.panel.setView("settings");
  is(settingsView.hidden, false, "The AI settings view opens");
  is(
    Number(document.getElementById("devspace-ai-limit-maxToolCalls").value),
    80,
    "The tool-call limit is filled from settings"
  );
  await gDevSpace.ai.saveLimits({ ...original, maxToolCalls: 123 });
  is(
    gDevSpace.ai.settings.limits.maxToolCalls,
    123,
    "Saving limits persists the user value"
  );
  is(
    Number(document.getElementById("devspace-ai-limit-maxToolCalls").value),
    123,
    "Saving limits refreshes the form"
  );
  await gDevSpace.ai.resetLimits();
  is(
    gDevSpace.ai.settings.limits.maxToolCalls,
    original.maxToolCalls,
    "Restoring defaults returns the production limit"
  );
});

add_task(async function test_overlay_dialogs_use_shared_tokens() {
  await waitForDevSpace();
  gDevSpace.openNewProject();
  const layer = document.getElementById("devspace-modal-layer");
  await TestUtils.waitForCondition(
    () => layer && !layer.hidden,
    "The project dialog opens"
  );
  const modal = layer.querySelector(".devspace-modal");
  const input = modal.querySelector(".devspace-input");
  const primary = modal.querySelector(
    ".devspace-modal-footer .devspace-button-primary"
  );
  const card = document.querySelector(".devspace-tool-card");
  is(
    getComputedStyle(modal).borderRadius,
    "18px",
    "Dialogs use the shared panel radius"
  );
  is(
    getComputedStyle(modal).backgroundColor,
    getComputedStyle(card).backgroundColor,
    "Dialogs use the shared card surface"
  );
  is(
    getComputedStyle(input).borderRadius,
    "10px",
    "Dialog inputs use the shared control radius"
  );
  is(
    getComputedStyle(primary).borderRadius,
    "10px",
    "Dialog primary actions use the shared control radius"
  );
  modal.querySelector(".devspace-modal-close")?.click();
  await TestUtils.waitForCondition(
    () => layer.hidden,
    "The project dialog closes"
  );
});

add_task(async function test_devspace_follows_live_zen_theme_tokens() {
  await waitForDevSpace();
  gDevSpace.openDashboard();
  await TestUtils.waitForCondition(
    () => !document.getElementById("devspace-dashboard").hidden,
    "The dashboard opens for the theme test"
  );
  const root = document.documentElement;
  const dashboard = document.getElementById("devspace-dashboard");
  const topbar = document.querySelector(".devspace-topbar");
  const card = document.querySelector(
    ".devspace-resource-empty-state, .devspace-tool-card"
  );
  const create = document.querySelector(
    ".devspace-quick-connect-button.is-primary, .devspace-ai-send"
  );
  const colors = () => ({
    background: getComputedStyle(dashboard).backgroundColor,
    toolbar: getComputedStyle(topbar).backgroundColor,
    card: card ? getComputedStyle(card).backgroundColor : "",
    create: create ? getComputedStyle(create).backgroundColor : "",
  });
  const before = colors();
  const overrides = {
    "--zen-main-browser-background": "rgb(22, 30, 38)",
    "--zen-main-browser-background-toolbar": "rgb(28, 36, 46)",
    "--zen-primary-color": "rgb(212, 82, 120)",
  };
  try {
    for (const [name, value] of Object.entries(overrides)) {
      root.style.setProperty(name, value);
    }
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    const after = colors();
    is(
      after.background,
      "rgb(22, 30, 38)",
      "The dashboard background follows the live Zen canvas color"
    );
    is(
      after.toolbar,
      "rgb(28, 36, 46)",
      "The top bar follows the live Zen toolbar color"
    );
    ok(after.card !== before.card, "Cards follow the live Zen accent surface");
    ok(
      after.create !== before.create,
      "Creation actions follow the live Zen accent"
    );
  } finally {
    for (const name of Object.keys(overrides)) {
      root.style.removeProperty(name);
    }
  }
});

add_task(async function test_ai_approval_surfaces_origin_and_sensitive() {
  await waitForDevSpace();
  const panel = gDevSpace.ai.panel;
  const mode = document.querySelector('#devspace-ai-mode option[value="auto"]');
  is(mode?.textContent, "Auto", "Auto mode is available");
  const policy = document.getElementById("devspace-ai-policy-note");
  ok(
    policy?.textContent.includes("starting site"),
    "The context view names the Auto-mode site scope"
  );
  ok(
    policy?.textContent.includes("sensitive"),
    "The context view explains the sensitive-action exception"
  );
  panel.addApproval({
    id: "test-approval",
    tool: "browser_type",
    domain: "https://example.com",
    sensitive: true,
    reason: "Type into a sensitive field.",
    target: { url: "https://example.com/account" },
    element: { tag: "input", text: "[redacted]" },
  });
  const card = document.getElementById("devspace-ai-approval");
  ok(!card.hidden, "The approval card opens");
  is(
    card.querySelector("#devspace-ai-approval-domain").textContent,
    "https://example.com",
    "The approval card names the live origin"
  );
  ok(
    !card.querySelector("#devspace-ai-approval-sensitive").hidden,
    "The approval card marks a sensitive field"
  );
  ok(
    card.querySelector('[data-ai-approval="allow_task"]').hidden,
    "Sensitive approvals do not offer misleading action memory"
  );
  ok(
    card.querySelector('[data-ai-approval="allow_domain"]').hidden,
    "Sensitive approvals do not offer site memory"
  );
  is(
    card.querySelector('[data-ai-approval="allow"]').textContent,
    "Allow once",
    "Regular approvals allow once"
  );
  panel.resolveApproval("test-approval");
  panel.addApproval({
    id: "upload-approval",
    tool: "browser_upload",
    domain: "https://example.com",
    sensitive: true,
    reason: "Choose a local file in the native picker.",
    target: { url: "https://example.com/upload" },
  });
  is(
    card.querySelector('[data-ai-approval="allow"]').textContent,
    "Choose file…",
    "Upload approvals open the native picker after consent"
  );
  ok(
    card
      .querySelector("#devspace-ai-approval-reason")
      .textContent.includes("native picker"),
    "Upload approvals explain the native file picker"
  );
  panel.resolveApproval("upload-approval");
  panel.clearTask();
});

add_task(async function test_ai_takeover_and_site_policy_controls() {
  await waitForDevSpace();
  const panel = gDevSpace.ai.panel;
  const root = document.getElementById("devspace-ai-root");
  const takeover = document.getElementById("devspace-ai-takeover");
  panel.clearTask();
  panel.setBusy(true);
  ok(
    takeover && !takeover.hidden,
    "Take over appears while the agent is active"
  );
  is(
    takeover.querySelector('[data-ai-action="take-over"]').textContent,
    "Take over",
    "Take over names its action"
  );
  panel.setBusy(false);
  ok(takeover.hidden, "Take over hides when the agent is idle");

  panel.setSitePolicies([
    {
      origin: "https://docs.example",
      decision: "allow",
      scope: "session",
    },
    {
      origin: "https://bank.example",
      decision: "deny",
      scope: "persistent",
    },
  ]);
  const rows = root.querySelectorAll("[data-ai-policy-row]");
  is(rows.length, 2, "Site policies render one row per origin");
  ok(
    rows[0].classList.contains("is-allow"),
    "Allowed site policies are marked allow"
  );
  ok(
    rows[1].classList.contains("is-deny"),
    "Blocked site policies are marked deny"
  );
  is(
    rows[0].querySelector(".devspace-ai-policy-scope").textContent,
    "Session",
    "Session-scoped site policies are labeled"
  );
  is(
    rows[1].querySelector(".devspace-ai-policy-scope").textContent,
    "Always",
    "Persistent site policies are labeled"
  );
  ok(
    root.querySelector("#devspace-ai-policy-decision"),
    "The policy form chooses allow or deny"
  );
  ok(
    root.querySelector("#devspace-ai-policy-scope"),
    "The policy form chooses session or persistent scope"
  );
  ok(
    document
      .getElementById("devspace-ai-policy-note")
      ?.textContent.includes("Denied sites"),
    "The policy note explains blocked sites"
  );
  panel.setSitePolicies([]);
  panel.clearTask();
  panel.setHarness("running");
  await gDevSpace.ai.takeOver();
  is(
    document.getElementById("devspace-ai-status").textContent,
    "You have control",
    "Take over hands control back to the user"
  );
  ok(
    document
      .getElementById("devspace-ai-transcript")
      .textContent.includes("You have control"),
    "Take over confirms the handoff in the transcript"
  );
  panel.clearTask();
  panel.setHarness("stopped");
});

add_task(async function test_dashboard_reference_layout_and_quick_connect() {
  const store = await waitForDevSpace();
  gDevSpace.openDashboard();
  await TestUtils.waitForCondition(
    () => !document.getElementById("devspace-dashboard").hidden,
    "The dashboard opens"
  );
  const dashboard = document.getElementById("devspace-dashboard");
  const project = store.getActiveProject();
  ok(project, "An active project is available");
  is(
    getComputedStyle(document.querySelector(".devspace-sidebar")).width,
    "72px",
    "The Space rail is compact at every width"
  );
  is(
    document.querySelector(".devspace-breadcrumb-current").textContent,
    "Overview",
    "The breadcrumb names the current overview"
  );
  is(
    document.querySelector("#devspace-resource-filter").placeholder,
    "Search or enter URL…",
    "The top bar search is an omnibox"
  );
  const grid = document.querySelector(".devspace-tool-grid");
  if (dashboard.getBoundingClientRect().width > 760) {
    is(
      getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      2,
      "Project tools use a two-column card grid"
    );
  }
  if (store.getResources(project.id).length) {
    info(
      "Skipping the first-resource empty state; the active Space has resources"
    );
    return;
  }
  const emptyState = document.getElementById("devspace-resource-empty-state");
  ok(!emptyState.hidden, "The first-resource card is visible");
  ok(
    document.getElementById("devspace-add-resource").hidden,
    "The duplicate header action is hidden when empty"
  );
  const quickConnect = emptyState.querySelectorAll(
    ".devspace-quick-connect-button"
  );
  is(
    quickConnect.length,
    4,
    "The empty state exposes four quick-connect actions"
  );
  emptyState.querySelector('[data-preset="github"]').click();
  const layer = document.getElementById("devspace-modal-layer");
  await TestUtils.waitForCondition(
    () => layer && !layer.hidden,
    "The quick-connect dialog opens"
  );
  const modal = layer.querySelector(".devspace-modal");
  const inputs = modal.querySelectorAll("input.devspace-input");
  const category = modal.querySelector("select.devspace-input");
  is(inputs[0].value, "GitHub", "The quick-connect preset fills the name");
  is(
    inputs[1].value,
    "https://github.com",
    "The quick-connect preset fills the URL"
  );
  is(
    category.value,
    "source-code",
    "The quick-connect preset selects the category"
  );
  modal.querySelector(".devspace-modal-close")?.click();
  await TestUtils.waitForCondition(
    () => layer.hidden,
    "The quick-connect dialog closes"
  );
});

add_task(async function test_ai_sidebar_resizes_browser_content() {
  await waitForDevSpace();
  const box = document.getElementById("devspace-ai-box");
  const splitter = document.getElementById("devspace-ai-splitter");
  const tabbox = document.getElementById("tabbrowser-tabbox");
  const panel = gDevSpace.ai.panel;
  const originalOpen = panel.open;
  panel.open = () => {};
  try {
    const before = tabbox.getBoundingClientRect().width;
    gDevSpace.ai.open();
    await TestUtils.waitForCondition(
      () => !box.classList.contains("is-collapsed"),
      "The native AI sidebar opens"
    );
    await new Promise(resolve => setTimeout(resolve, 500));
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    is(
      document
        .getElementById("devspace-ai-toggle")
        .getAttribute("aria-pressed"),
      "true",
      "The AI toggle reflects the open state"
    );
    if (box.classList.contains("is-fullscreen")) {
      ok(true, "A narrow window uses the full-screen AI surface");
    } else {
      const during = tabbox.getBoundingClientRect().width;
      ok(
        during < before,
        "Opening the AI sidebar shrinks the browser content viewport"
      );
      is(
        tabbox.getAttribute("devspace-ai-open"),
        "true",
        "The content area records the docked AI state"
      );
      ok(!splitter.collapsed, "The native splitter is visible when docked");
      const widthBeforeKey = box.getBoundingClientRect().width;
      splitter.focus();
      splitter.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowLeft",
          bubbles: true,
          cancelable: true,
        })
      );
      await new Promise(resolve => setTimeout(resolve, 260));
      const widthAfterLeft = box.getBoundingClientRect().width;
      ok(
        widthAfterLeft > widthBeforeKey,
        "ArrowLeft expands the AI sidebar from the splitter"
      );
      const rightEvent = new KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      });
      splitter.dispatchEvent(rightEvent);
      await TestUtils.waitForCondition(
        () => Math.abs(box.getBoundingClientRect().width - widthBeforeKey) <= 1,
        "ArrowRight restores the AI sidebar width",
        50,
        800
      );
      const widthAfterRight = box.getBoundingClientRect().width;
      info(
        `AI widths before=${widthBeforeKey} left=${widthAfterLeft} right=${widthAfterRight} rightPrevented=${rightEvent.defaultPrevented} styleWidth=${box.style.getPropertyValue("--devspace-ai-width")} class=${box.className} splitter=${splitter.collapsed}`
      );
      ok(
        Math.abs(widthAfterRight - widthBeforeKey) <= 1,
        "ArrowRight restores the AI sidebar width"
      );
    }
    gDevSpace.ai.close();
    await TestUtils.waitForCondition(
      () => box.classList.contains("is-collapsed"),
      "The native AI sidebar closes"
    );
    await new Promise(resolve => setTimeout(resolve, 260));
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    const after = tabbox.getBoundingClientRect().width;
    ok(
      Math.abs(after - before) <= 1,
      "Closing the AI sidebar restores the browser content viewport"
    );
    is(
      document
        .getElementById("devspace-ai-toggle")
        .getAttribute("aria-pressed"),
      "false",
      "The AI toggle reflects the closed state"
    );
  } finally {
    panel.open = originalOpen;
    if (!box.classList.contains("is-collapsed")) {
      gDevSpace.ai.close();
    }
  }
});

add_task(async function test_ai_chat_scrolls_inside_the_panel() {
  await waitForDevSpace();
  const box = document.getElementById("devspace-ai-box");
  const wrapper = document.getElementById("zen-tabbox-wrapper");
  const panel = gDevSpace.ai.panel;
  try {
    gDevSpace.ai.open();
    await TestUtils.waitForCondition(
      () => !box.classList.contains("is-collapsed"),
      "The AI sidebar opens for the scroll test"
    );
    await new Promise(resolve => setTimeout(resolve, 260));
    panel.clearTask();
    for (let index = 0; index < 30; index++) {
      panel.addMessage({
        role: "assistant",
        text: `Scrollable transcript message ${index}. `.repeat(6),
      });
    }
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    const transcript = document.getElementById("devspace-ai-transcript");
    const composer = document.querySelector(".devspace-ai-composer");
    ok(
      transcript.scrollHeight > transcript.clientHeight,
      "A long AI chat scrolls inside its transcript"
    );
    const boxRect = box.getBoundingClientRect();
    ok(
      composer.getBoundingClientRect().bottom <= boxRect.bottom + 1,
      "The AI composer stays inside the panel instead of extending the tab"
    );
    if (!box.classList.contains("is-fullscreen")) {
      const wrapperRect = wrapper.getBoundingClientRect();
      ok(
        boxRect.height <= wrapperRect.height + 1,
        "The docked AI panel stays inside the browser content height"
      );
    }
  } finally {
    panel.clearTask();
    if (!box.classList.contains("is-collapsed")) {
      gDevSpace.ai.close();
    }
  }
});

add_task(async function test_project_and_resource_icons_reject_urls() {
  const { normalizeProjectIcon, normalizeResourceIcon } = utilsModule;
  is(
    normalizeProjectIcon("chrome://browser/skin/zen-icons/selectab"),
    "◆",
    "A raw workspace icon URL never becomes a visible project glyph"
  );
  is(
    normalizeProjectIcon("\uFFFD-+"),
    "◆",
    "A corrupted project glyph falls back to the default"
  );
  is(normalizeProjectIcon("🚀"), "🚀", "A short emoji project icon is kept");
  is(
    normalizeProjectIcon("👨‍👩‍👧‍👦"),
    "👨‍👩‍👧‍👦",
    "A multi-codepoint emoji project icon is kept"
  );
  is(
    normalizeProjectIcon("hello world"),
    "◆",
    "A project icon containing whitespace is rejected"
  );
  is(
    normalizeResourceIcon("https://example.com/icon"),
    "",
    "A resource icon URL is rejected"
  );
  is(
    normalizeResourceIcon("◆"),
    "",
    "The default project glyph is not used as a resource icon"
  );
  is(normalizeResourceIcon("📚"), "📚", "A short emoji resource icon is kept");
});

add_task(async function test_dashboard_resource_open_hides_dashboard() {
  const store = await waitForDevSpace();
  const project = store.getProjectByWorkspaceId(
    gZenWorkspaces.getActiveWorkspace().uuid
  );
  ok(project, "The active workspace has a project for the open-action test");
  const resource = store.addResource(project.id, {
    name: "Open target",
    url: "http://127.0.0.1:9/devspace-open-test",
    category: "other",
  });
  const originalTab = gBrowser.selectedTab;
  const blankTab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "about:blank"
  );
  try {
    const dashboard = document.getElementById("devspace-dashboard");
    await TestUtils.waitForCondition(
      () =>
        !dashboard.hidden &&
        dashboard.querySelector(
          `.devspace-resource-card[data-resource-id="${resource.id}"]`
        ),
      "The dashboard renders the resource card"
    );
    const button = dashboard.querySelector(
      `.devspace-resource-card[data-resource-id="${resource.id}"] [data-action="open-resource"]`
    );
    ok(button, "The resource card exposes an Open action");
    const beforeTabs = gBrowser.tabs.length;
    button.click();
    is(gBrowser.tabs.length, beforeTabs + 1, "Open creates a new browser tab");
    ok(gBrowser.selectedTab !== blankTab, "Open selects the new resource tab");
    ok(
      dashboard.hidden,
      "The dashboard hides immediately when the resource tab opens"
    );
    await new Promise(resolve => setTimeout(resolve, 150));
    ok(
      dashboard.hidden,
      "The dashboard stays hidden while the tab is still on its initial about:blank document"
    );
    is(
      gBrowser.selectedTab.getAttribute("zen-workspace-id"),
      project.workspaceId,
      "The opened tab belongs to the project workspace"
    );
  } finally {
    if (gBrowser.selectedTab !== blankTab) {
      const opened = gBrowser.selectedTab;
      if (opened !== originalTab) {
        gBrowser.removeTab(opened, { animate: false });
      }
    }
    if (blankTab.isConnected) {
      gBrowser.removeTab(blankTab, { animate: false });
    }
    if (originalTab?.isConnected) {
      gBrowser.selectedTab = originalTab;
    }
    store.removeResource(project.id, resource.id);
    await store.flush();
  }
});

add_task(async function test_unlinked_project_repairs_workspace_and_opens() {
  const store = await waitForDevSpace();
  const originalWorkspace = gZenWorkspaces.getActiveWorkspace();
  const originalProject = store.getProjectByWorkspaceId(originalWorkspace.uuid);
  const project = store.createProject({
    name: "Recovered project",
    description: "",
    color: "teal",
    workspaceId: null,
    defaultIdentityId: null,
  });
  const resource = store.addResource(project.id, {
    name: "Recovered resource",
    url: "http://127.0.0.1:9/devspace-recovered",
    category: "other",
  });
  try {
    const switched = await gDevSpace.switchProject(project.id);
    ok(switched, "Switching to an unlinked project succeeds");
    const linked = store.getProject(project.id);
    ok(
      linked.workspaceId,
      "Switching to an unlinked project creates and links a workspace"
    );
    is(
      gZenWorkspaces.getActiveWorkspace().uuid,
      linked.workspaceId,
      "The repaired workspace becomes active"
    );
    is(
      store.getActiveProject().id,
      project.id,
      "The repaired project becomes the active project"
    );
    gDevSpace.openDashboard();
    const dashboard = document.getElementById("devspace-dashboard");
    await TestUtils.waitForCondition(
      () =>
        !dashboard.hidden &&
        dashboard.querySelector(
          `.devspace-resource-card[data-resource-id="${resource.id}"]`
        ),
      "The repaired project renders its dashboard"
    );
    const button = dashboard.querySelector(
      `.devspace-resource-card[data-resource-id="${resource.id}"] [data-action="open-resource"]`
    );
    const beforeTabs = gBrowser.tabs.length;
    button.click();
    is(
      gBrowser.tabs.length,
      beforeTabs + 1,
      "The repaired project opens its resource in a new tab"
    );
    ok(
      dashboard.hidden,
      "The repaired dashboard hides when its resource tab opens"
    );
    is(
      gBrowser.selectedTab.getAttribute("zen-workspace-id"),
      linked.workspaceId,
      "The opened resource tab is scoped to the repaired workspace"
    );
    gBrowser.removeTab(gBrowser.selectedTab, { animate: false });
  } finally {
    if (originalWorkspace) {
      await gZenWorkspaces.changeWorkspaceWithID(originalWorkspace.uuid);
    }
    if (originalProject) {
      store.setActiveProject(originalProject.id);
    }
    store.deleteProject(project.id);
    await store.flush();
  }
});
