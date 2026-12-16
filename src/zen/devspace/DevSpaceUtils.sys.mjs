/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Pure helpers shared by the DEVSPACE store, browser UI and tests. Keep this
// file free of chrome-only globals so it can be exercised outside a build.

export const DEVSPACE_SCHEMA_VERSION = 2;

export const MAX_RESOURCE_URL_LENGTH = 4096;
export const MAX_NAME_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 400;
export const MAX_RESOURCES_PER_PROJECT = 250;
export const MAX_PROJECTS = 100;
export const MAX_SNAPSHOTS_PER_PROJECT = 10;
export const MAX_TABS_PER_SNAPSHOT = 100;
export const MAX_PARKED_TABS = 250;
export const MAX_RECENT_RESOURCES = 30;

export const RESOURCE_CATEGORIES = Object.freeze([
  "source-code",
  "deployment",
  "database",
  "local-development",
  "documentation",
  "api-tools",
  "ai-tools",
  "other",
]);

export const RESOURCE_CATEGORY_LABELS = Object.freeze({
  "source-code": "Source Code",
  deployment: "Deployment",
  database: "Database",
  "local-development": "Local Development",
  documentation: "Documentation",
  "api-tools": "API Tools",
  "ai-tools": "AI Tools",
  other: "Other",
});

export const RESOURCE_CATEGORY_ICONS = Object.freeze({
  "source-code": "chrome://browser/skin/zen-icons/selectable/code.svg",
  deployment: "chrome://browser/skin/zen-icons/selectable/globe.svg",
  database: "chrome://browser/skin/zen-icons/library.svg",
  "local-development":
    "chrome://browser/skin/zen-icons/selectable/terminal.svg",
  documentation: "chrome://browser/skin/zen-icons/selectable/book.svg",
  "api-tools": "chrome://browser/skin/zen-icons/link.svg",
  "ai-tools": "chrome://browser/skin/zen-icons/sparkles.svg",
  other: "chrome://browser/skin/zen-icons/selectable/folder.svg",
});

export const PROJECT_COLORS = Object.freeze([
  { id: "slate", label: "Slate", value: "light-dark(#475569, #94a3b8)" },
  { id: "teal", label: "Teal", value: "light-dark(#0f766e, #5eead4)" },
  { id: "amber", label: "Amber", value: "light-dark(#b45309, #f2b35c)" },
  { id: "blue", label: "Blue", value: "light-dark(#0369a1, #7dd3fc)" },
  { id: "purple", label: "Purple", value: "light-dark(#6d28d9, #c4b5fd)" },
  { id: "rose", label: "Rose", value: "light-dark(#be123c, #fda4af)" },
  { id: "green", label: "Green", value: "light-dark(#15803d, #86efac)" },
  { id: "orange", label: "Orange", value: "light-dark(#c2410c, #fdba74)" },
]);

const SENSITIVE_QUERY_KEYS = new Set([
  "access_token",
  "accesstoken",
  "api_key",
  "apikey",
  "auth",
  "authorization",
  "client_secret",
  "clientsecret",
  "code",
  "credential",
  "credentials",
  "id_token",
  "idtoken",
  "key",
  "otp",
  "passcode",
  "password",
  "refresh_token",
  "refreshtoken",
  "secret",
  "session",
  "session_id",
  "sessionid",
  "sig",
  "signature",
  "token",
]);

const LOCAL_HOSTS = new Set([
  "0.0.0.0",
  "::1",
  "[::1]",
  "host.docker.internal",
  "localhost",
]);

const SENSITIVE_FRAGMENT_RE =
  /(?:^|[#&?])(?:access_token|id_token|refresh_token|token|api[_-]?key|secret|password)=/i;

/**
 * @param {unknown} value
 * @param {number} maximum
 * @returns {string}
 */
export function trimText(value, maximum = MAX_NAME_LENGTH) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, maximum);
}

/**
 * Project icons are short glyphs. Zen workspaces can also carry SVG URLs; those
 * are not valid here because DEVSPACE renders icons as text, so fall back to
 * the default glyph instead of showing a URL in the sidebar.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeProjectIcon(value) {
  const icon = trimText(value, 200);
  if (!icon || icon === "\u25c6") {
    return "\u25c6";
  }
  if (
    icon.includes("\uFFFD") ||
    [...icon].length > 16 ||
    icon.includes("://") ||
    /[\\/\s]/.test(icon)
  ) {
    return "\u25c6";
  }
  return icon;
}

/**
 * Resource icons are optional single glyphs. Reject anything that looks like a
 * URL or contains whitespace so a broken icon can never become visible text.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeResourceIcon(value) {
  const icon = trimText(value, 40);
  if (!icon || icon === "\u25c6") {
    return "";
  }
  if (
    icon.includes("\uFFFD") ||
    [...icon].length > 16 ||
    icon.includes("://") ||
    /[\\/\s]/.test(icon)
  ) {
    return "";
  }
  return icon;
}

/**
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
export function clampInteger(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.trunc(number);
}

/**
 * @template T
 * @param {unknown} value
 * @param {readonly T[]} allowed
 * @param {T} fallback
 * @returns {T}
 */
export function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function makeId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  // This fallback is only for unusual test environments. Browser and Node
  // builds both provide crypto.randomUUID.
  return `devspace-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function nowISOString() {
  return new Date().toISOString();
}

/**
 * Returns true when a bare hostname should be treated as a local development
 * address. We deliberately do not auto-prefix arbitrary bare domains: a typo
 * such as `example.comm` should not silently become an HTTP URL.
 *
 * @param {string} hostname
 */
export function isLocalDevelopmentHost(hostname) {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return (
    LOCAL_HOSTS.has(normalized) ||
    normalized.endsWith(".localhost") ||
    normalized.startsWith("127.") ||
    normalized.startsWith("[::1]")
  );
}

/**
 * Extracts the query keys that must never be persisted. The list is
 * intentionally conservative; a URL with one of these keys is treated as an
 * authentication URL, not as a project resource.
 *
 * @param {URL} url
 * @returns {string[]}
 */
export function sensitiveQueryKeys(url) {
  const found = [];
  for (const key of url.searchParams.keys()) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
      found.push(key);
    }
  }
  return found;
}

/**
 * Validates and canonicalizes a user-provided resource URL.
 *
 * Allowed schemes are HTTP and HTTPS only. Local development addresses may be
 * entered without a scheme. Credentials, fragments containing tokens, and
 * common token-bearing query parameters are rejected so DEVSPACE never writes
 * authentication secrets to its metadata file.
 *
 * @param {unknown} value
 * @returns {{ok: true, url: string} | {ok: false, reason: string}}
 */
export function validateResourceUrl(value) {
  if (typeof value !== "string") {
    return { ok: false, reason: "Enter a URL." };
  }
  let input = value.trim();
  if (!input) {
    return { ok: false, reason: "Enter a URL." };
  }
  if (input.length > MAX_RESOURCE_URL_LENGTH) {
    return { ok: false, reason: "The URL is too long." };
  }

  try {
    let parsed;
    // `localhost:3000` is parsed by the URL constructor as an unknown
    // `localhost:` scheme. Treat addresses without a recognized web scheme as
    // bare hosts first, then apply the local-only rule.
    const hasWebScheme =
      /^(?:https?|javascript|data|file|about|vbscript|blob|chrome|resource):/i.test(
        input
      );
    if (!hasWebScheme) {
      const candidate = new URL(`http://${input}`);
      if (!isLocalDevelopmentHost(candidate.hostname)) {
        return { ok: false, reason: "Use a full http:// or https:// URL." };
      }
      parsed = candidate;
      input = parsed.href;
    } else {
      parsed = new URL(input);
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        ok: false,
        reason: "Only http:// and https:// resources are supported.",
      };
    }
    if (parsed.username || parsed.password) {
      return {
        ok: false,
        reason: "URLs with embedded credentials are blocked.",
      };
    }
    if (!parsed.hostname) {
      return { ok: false, reason: "The URL needs a hostname." };
    }
    if (sensitiveQueryKeys(parsed).length) {
      return {
        ok: false,
        reason:
          "This URL appears to contain an access token. Save the service URL without credentials.",
      };
    }
    if (SENSITIVE_FRAGMENT_RE.test(parsed.hash)) {
      return {
        ok: false,
        reason:
          "This URL appears to contain an access token in its fragment. Save the service URL without credentials.",
      };
    }
    if (parsed.href.length > MAX_RESOURCE_URL_LENGTH) {
      return { ok: false, reason: "The normalized URL is too long." };
    }
    return { ok: true, url: parsed.href };
  } catch {
    return { ok: false, reason: "Enter a valid http:// or https:// URL." };
  }
}

/**
 * Makes a tab URL safe for a session snapshot. Auth-bearing query parameters
 * and fragments are removed instead of being persisted. Internal pages, file
 * URLs, and other non-web schemes are not snapshotted.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
export function sanitizeSnapshotUrl(value) {
  if (typeof value !== "string") {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  for (const key of sensitiveQueryKeys(parsed)) {
    parsed.searchParams.delete(key);
  }
  parsed.hash = "";
  const href = parsed.href;
  if (href.length > MAX_RESOURCE_URL_LENGTH) {
    return null;
  }
  return href;
}

export function projectColorValue(colorId) {
  return (
    PROJECT_COLORS.find(color => color.id === colorId)?.value ??
    PROJECT_COLORS[0].value
  );
}

export function resourceCategoryLabel(category) {
  return RESOURCE_CATEGORY_LABELS[category] ?? RESOURCE_CATEGORY_LABELS.other;
}

/**
 * @param {unknown} raw
 * @param {number} fallback
 */
function normalizedTimestamp(raw, fallback) {
  if (typeof raw === "string") {
    const timestamp = Date.parse(raw);
    if (Number.isFinite(timestamp)) {
      return new Date(timestamp).toISOString();
    }
  }
  return fallback;
}

/**
 * @param {unknown} raw
 * @param {string} fallbackId
 */
export function normalizeIdentity(raw, fallbackId = makeId()) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const containerId = clampInteger(raw.containerId, 0);
  if (containerId <= 0) {
    return null;
  }
  const createdAt = normalizedTimestamp(raw.createdAt, nowISOString());
  return {
    id: trimText(raw.id, 100) || fallbackId,
    name: trimText(raw.name) || `Identity ${containerId}`,
    icon: trimText(raw.icon, 40) || "fingerprint",
    color: trimText(raw.color, 40) || "blue",
    containerId,
    createdAt,
    updatedAt: normalizedTimestamp(raw.updatedAt, createdAt),
  };
}

/**
 * @param {unknown} raw
 * @param {string[]} ignoredKeys
 */
export function normalizeProject(raw, ignoredKeys = []) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const createdAt = normalizedTimestamp(raw.createdAt, nowISOString());
  const project = {
    id: trimText(raw.id, 100) || makeId(),
    name: trimText(raw.name) || "Untitled project",
    description: trimText(raw.description, MAX_DESCRIPTION_LENGTH),
    icon: normalizeProjectIcon(raw.icon),
    color: oneOf(
      trimText(raw.color, 40),
      PROJECT_COLORS.map(color => color.id),
      "slate"
    ),
    workspaceId: trimText(raw.workspaceId, 100) || null,
    defaultIdentityId: trimText(raw.defaultIdentityId, 100) || null,
    archivedAt: normalizedTimestamp(raw.archivedAt, null),
    createdAt,
    updatedAt: normalizedTimestamp(raw.updatedAt, createdAt),
    lastOpenedAt: normalizedTimestamp(raw.lastOpenedAt, createdAt),
  };
  for (const key of ignoredKeys) {
    delete project[key];
  }
  return project;
}

/**
 * @param {unknown} raw
 * @param {string} projectId
 */
export function normalizeResource(raw, projectId) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const validated = validateResourceUrl(raw.url);
  if (!validated.ok) {
    return null;
  }
  const createdAt = normalizedTimestamp(raw.createdAt, nowISOString());
  return {
    id: trimText(raw.id, 100) || makeId(),
    projectId,
    name: trimText(raw.name) || validated.url,
    url: validated.url,
    category: oneOf(trimText(raw.category, 40), RESOURCE_CATEGORIES, "other"),
    icon: normalizeResourceIcon(raw.icon),
    identityId: trimText(raw.identityId, 100) || null,
    pinned: Boolean(raw.pinned),
    sortOrder: clampInteger(raw.sortOrder, 0),
    createdAt,
    updatedAt: normalizedTimestamp(raw.updatedAt, createdAt),
  };
}

/**
 * @param {unknown} raw
 */
export function normalizeSnapshot(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const createdAt = normalizedTimestamp(raw.createdAt, nowISOString());
  const tabs = [];
  let activeTabIndex = -1;
  for (const value of Array.isArray(raw.tabs) ? raw.tabs : []) {
    if (tabs.length >= MAX_TABS_PER_SNAPSHOT) {
      break;
    }
    if (!value || typeof value !== "object") {
      continue;
    }
    const url = sanitizeSnapshotUrl(value.url);
    if (!url) {
      continue;
    }
    if (value.active) {
      activeTabIndex = tabs.length;
    }
    tabs.push({
      url,
      title: trimText(value.title, 200),
      pinned: Boolean(value.pinned),
      userContextId: Math.max(0, clampInteger(value.userContextId, 0)),
      active: Boolean(value.active),
    });
  }
  if (!tabs.length) {
    return null;
  }
  return {
    id: trimText(raw.id, 100) || makeId(),
    projectId: trimText(raw.projectId, 100),
    workspaceId: trimText(raw.workspaceId, 100) || null,
    tabs,
    activeTabIndex: activeTabIndex >= 0 ? activeTabIndex : 0,
    createdAt,
    updatedAt: normalizedTimestamp(raw.updatedAt, createdAt),
  };
}

/**
 * @param {unknown} raw
 */
export function normalizeParkedTab(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const url = sanitizeSnapshotUrl(raw.url);
  if (!url) {
    return null;
  }
  const createdAt = normalizedTimestamp(raw.createdAt, nowISOString());
  return {
    id: trimText(raw.id, 100) || makeId(),
    projectId: trimText(raw.projectId, 100),
    url,
    title: trimText(raw.title, 200),
    pinned: Boolean(raw.pinned),
    userContextId: Math.max(0, clampInteger(raw.userContextId, 0)),
    createdAt,
  };
}

/**
 * @param {unknown} raw
 */
export function normalizeRecentResource(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const id = trimText(raw.id, 100);
  if (!id) {
    return null;
  }
  return {
    id,
    projectId: trimText(raw.projectId, 100),
    openedAt: normalizedTimestamp(raw.openedAt, nowISOString()),
  };
}

/**
 * @param {unknown} raw
 */
export function normalizeRecovery(raw) {
  const recovery = raw && typeof raw === "object" ? raw : {};
  return {
    lastStartupAt: normalizedTimestamp(recovery.lastStartupAt, null),
    lastShutdownAt: normalizedTimestamp(recovery.lastShutdownAt, null),
    lastCrashAt: normalizedTimestamp(recovery.lastCrashAt, null),
    lastRecoveryAt: normalizedTimestamp(recovery.lastRecoveryAt, null),
    lastShutdownClean:
      typeof recovery.lastShutdownClean === "boolean"
        ? recovery.lastShutdownClean
        : true,
    crashCount: Math.max(0, clampInteger(recovery.crashCount, 0)),
    needsRecovery: Boolean(recovery.needsRecovery),
  };
}

/**
 * @param {unknown} raw
 */
export function normalizeSettings(raw) {
  const settings = raw && typeof raw === "object" ? raw : {};
  return {
    restoreLastProject:
      typeof settings.restoreLastProject === "boolean"
        ? settings.restoreLastProject
        : true,
    autoSnapshot:
      typeof settings.autoSnapshot === "boolean" ? settings.autoSnapshot : true,
    confirmUnload:
      typeof settings.confirmUnload === "boolean"
        ? settings.confirmUnload
        : true,
    autoRecovery:
      typeof settings.autoRecovery === "boolean" ? settings.autoRecovery : true,
    showHomeOnNewTab:
      typeof settings.showHomeOnNewTab === "boolean"
        ? settings.showHomeOnNewTab
        : true,
  };
}

export function createDefaultState() {
  return {
    schemaVersion: DEVSPACE_SCHEMA_VERSION,
    projects: [],
    identities: [],
    resources: [],
    snapshots: [],
    parkedTabs: [],
    recentResources: [],
    settings: normalizeSettings({}),
    recovery: normalizeRecovery({}),
    activeProjectId: null,
    updatedAt: nowISOString(),
  };
}

/**
 * Validates a whole persisted state object. Unknown properties are discarded,
 * invalid resources (including unsafe URLs) are dropped, and cross-project
 * references are repaired. Corruption in one record does not throw away every
 * other project.
 *
 * @param {unknown} raw
 * @returns {{state: ReturnType<typeof createDefaultState>, changed: boolean, dropped: {resources: number, snapshots: number, projects: number}}}
 */
// This function is deliberately linear and explicit: each collection has its
// own validation rules and reference repair. Splitting it would make it harder
// to see the whole corruption-recovery contract in one place.
// eslint-disable-next-line complexity
export function normalizeState(raw) {
  const state = createDefaultState();
  if (!raw || typeof raw !== "object") {
    return {
      state,
      changed: true,
      dropped: { resources: 0, snapshots: 0, projects: 0 },
    };
  }

  const dropped = { resources: 0, snapshots: 0, projects: 0 };
  const projectIds = new Set();
  const workspaceIds = new Set();
  for (const value of Array.isArray(raw.projects) ? raw.projects : []) {
    if (state.projects.length >= MAX_PROJECTS) {
      break;
    }
    const project = normalizeProject(value);
    if (!project) {
      dropped.projects++;
      continue;
    }
    if (projectIds.has(project.id)) {
      dropped.projects++;
      continue;
    }
    if (project.workspaceId) {
      if (workspaceIds.has(project.workspaceId)) {
        // A workspace can only back one active project. Keep the first mapping
        // and archive the duplicate so it cannot reappear as an active ghost.
        project.workspaceId = null;
        project.archivedAt = project.archivedAt || nowISOString();
      } else {
        workspaceIds.add(project.workspaceId);
      }
    }
    projectIds.add(project.id);
    state.projects.push(project);
  }

  const identityIds = new Set();
  const containerIds = new Set();
  for (const value of Array.isArray(raw.identities) ? raw.identities : []) {
    const identity = normalizeIdentity(value);
    if (
      !identity ||
      identityIds.has(identity.id) ||
      containerIds.has(identity.containerId)
    ) {
      continue;
    }
    identityIds.add(identity.id);
    containerIds.add(identity.containerId);
    state.identities.push(identity);
  }

  for (const project of state.projects) {
    if (
      project.defaultIdentityId &&
      !identityIds.has(project.defaultIdentityId)
    ) {
      project.defaultIdentityId = null;
    }
  }

  let sortLess = 0;
  for (const value of Array.isArray(raw.resources) ? raw.resources : []) {
    if (!value || typeof value !== "object") {
      dropped.resources++;
      continue;
    }
    const projectId = trimText(value.projectId, 100);
    if (!projectIds.has(projectId)) {
      dropped.resources++;
      continue;
    }
    const resource = normalizeResource(value, projectId);
    if (!resource) {
      dropped.resources++;
      continue;
    }
    resource.sortOrder = Number.isFinite(Number(value.sortOrder))
      ? clampInteger(value.sortOrder, sortLess)
      : sortLess;
    sortLess++;
    if (resource.identityId && !identityIds.has(resource.identityId)) {
      resource.identityId = null;
    }
    const projectResourceCount = state.resources.filter(
      item => item.projectId === projectId
    ).length;
    if (projectResourceCount >= MAX_RESOURCES_PER_PROJECT) {
      dropped.resources++;
      continue;
    }
    state.resources.push(resource);
  }

  for (const value of Array.isArray(raw.snapshots) ? raw.snapshots : []) {
    const snapshot = normalizeSnapshot(value);
    if (!snapshot || !projectIds.has(snapshot.projectId)) {
      dropped.snapshots++;
      continue;
    }
    const projectSnapshotCount = state.snapshots.filter(
      item => item.projectId === snapshot.projectId
    ).length;
    if (projectSnapshotCount >= MAX_SNAPSHOTS_PER_PROJECT) {
      dropped.snapshots++;
      continue;
    }
    state.snapshots.push(snapshot);
  }

  for (const value of Array.isArray(raw.parkedTabs) ? raw.parkedTabs : []) {
    const parked = normalizeParkedTab(value);
    if (!parked || !projectIds.has(parked.projectId)) {
      continue;
    }
    if (state.parkedTabs.length >= MAX_PARKED_TABS) {
      break;
    }
    state.parkedTabs.push(parked);
  }

  for (const value of Array.isArray(raw.recentResources)
    ? raw.recentResources
    : []) {
    const recent = normalizeRecentResource(value);
    if (!recent) {
      continue;
    }
    if (
      !state.resources.some(
        resource =>
          resource.id === recent.id && resource.projectId === recent.projectId
      )
    ) {
      continue;
    }
    if (state.recentResources.length >= MAX_RECENT_RESOURCES) {
      break;
    }
    state.recentResources.push(recent);
  }

  state.settings = normalizeSettings(raw.settings);
  state.recovery = normalizeRecovery(raw.recovery);
  const activeProjectId = trimText(raw.activeProjectId, 100);
  state.activeProjectId = state.projects.some(
    project => project.id === activeProjectId && !project.archivedAt
  )
    ? activeProjectId
    : (state.projects.find(project => !project.archivedAt)?.id ?? null);
  state.updatedAt = normalizedTimestamp(raw.updatedAt, nowISOString());

  // Migrations are intentionally bounded by the normalizers above: every
  // version receives the same validation and reference repair. The version
  // itself is only metadata, so an older file is upgraded in place once it
  // passes validation.
  const rawSchemaVersion = Number(raw.schemaVersion);
  const futureVersion =
    Number.isFinite(rawSchemaVersion) &&
    rawSchemaVersion > DEVSPACE_SCHEMA_VERSION;
  const migratedFrom =
    Number.isFinite(rawSchemaVersion) && rawSchemaVersion > 0
      ? rawSchemaVersion
      : 0;
  if (raw.schemaVersion !== DEVSPACE_SCHEMA_VERSION) {
    state.schemaVersion = DEVSPACE_SCHEMA_VERSION;
  }

  const migratedFromResult =
    !futureVersion && raw.schemaVersion !== DEVSPACE_SCHEMA_VERSION
      ? migratedFrom
      : null;
  return {
    state,
    migratedFrom: migratedFromResult,
    futureVersion,
    changed:
      raw.schemaVersion !== DEVSPACE_SCHEMA_VERSION ||
      dropped.resources > 0 ||
      dropped.snapshots > 0 ||
      dropped.projects > 0,
    dropped,
  };
}

/**
 * Sort resources for display: pinned first, then explicit sortOrder, then
 * case-insensitive name. Does not mutate the input.
 *
 * @param {Array<{pinned: boolean, sortOrder: number, name: string}>} resources
 */
export function sortResources(resources) {
  return [...resources].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

/**
 * Return duplicate groups for currently open tabs. Grouping is by exact
 * sanitized URL; fragments are retained because they commonly address distinct
 * documentation sections.
 *
 * @param {Array<{url: string, userContextId?: number, tab: unknown}>} tabs
 */
export function groupDuplicateTabs(tabs) {
  const groups = new Map();
  for (const entry of tabs) {
    if (!entry?.url) {
      continue;
    }
    let key = entry.url;
    try {
      const url = new URL(entry.url);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        continue;
      }
      url.hash = "";
      const userContextId = Number(entry.userContextId) || 0;
      key = `${userContextId}\u0000${url.href}`;
    } catch {
      continue;
    }
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  return [...groups.values()].filter(group => group.length > 1);
}

export function formatRelativeTime(isoString, now = Date.now()) {
  const timestamp = Date.parse(isoString);
  if (!Number.isFinite(timestamp)) {
    return "Unknown";
  }
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 45) {
    return "Just now";
  }
  if (seconds < 90) {
    return "1 min ago";
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)} min ago`;
  }
  if (seconds < 5400) {
    return "1 hr ago";
  }
  if (seconds < 86400) {
    return `${Math.round(seconds / 3600)} hr ago`;
  }
  if (seconds < 172800) {
    return "Yesterday";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year:
      new Date(timestamp).getFullYear() === new Date(now).getFullYear()
        ? undefined
        : "numeric",
  }).format(new Date(timestamp));
}
