/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  createDefaultState,
  DEVSPACE_SCHEMA_VERSION,
  makeId,
  MAX_PARKED_TABS,
  MAX_RECENT_RESOURCES,
  MAX_SNAPSHOTS_PER_PROJECT,
  normalizeParkedTab,
  normalizeProject,
  normalizeProjectIcon,
  normalizeRecovery,
  normalizeResource,
  normalizeSettings,
  normalizeSnapshot,
  normalizeState,
  nowISOString,
  sortResources,
  trimText,
  validateResourceUrl,
} from "resource:///modules/zen/devspace/DevSpaceUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  AsyncShutdown: "resource://gre/modules/AsyncShutdown.sys.mjs",
  DeferredTask: "resource://gre/modules/DeferredTask.sys.mjs",
});

export const DEVSPACE_STATE_CHANGED = "devspace-state-changed";

const STATE_FILE_NAME = "state.json";
const BACKUP_FILE_NAME = "state.backup.json";
const SAVE_DELAY_MS = 400;

function profileFile(...parts) {
  return PathUtils.join(PathUtils.profileDir, "devspace", ...parts);
}

function clone(value) {
  return structuredClone(value);
}

/**
 * DEVSPACE's private metadata store.
 *
 * Browser-owned state (tabs, history, cookies, container storage) remains in
 * Firefox/Zen. This file only holds project mappings, saved resource URLs,
 * presentation metadata, and sanitized session hints. It is deliberately
 * separate from the Firefox session store so neither system can corrupt the
 * other's format.
 */
export class DevSpaceStore {
  #state = createDefaultState();
  #filePath = profileFile(STATE_FILE_NAME);
  #backupPath = profileFile(BACKUP_FILE_NAME);
  #initPromise = null;
  #initialized = false;
  #saveTask = null;
  #saveChain = Promise.resolve();
  #lastSaveError = null;
  #loadReport = null;
  #shutdownClean = false;
  #readOnly = false;

  get initialized() {
    return this.#initialized;
  }

  get filePath() {
    return this.#filePath;
  }

  get backupPath() {
    return this.#backupPath;
  }

  get readOnly() {
    return this.#readOnly;
  }

  get lastSaveError() {
    return this.#lastSaveError;
  }

  async init() {
    if (!this.#initPromise) {
      this.#initPromise = this.#load();
    }
    return this.#initPromise;
  }

  async #load() {
    let raw = null;
    let primaryError = null;
    let corruptCopyPath = null;
    let usedBackup = false;
    try {
      raw = await IOUtils.readJSON(this.#filePath);
    } catch (error) {
      if (error?.name !== "NotFoundError") {
        primaryError = error;
        corruptCopyPath = await this.#preserveCorruptFile(error);
        raw = await this.#readBackup();
        usedBackup = !!raw;
      }
    }

    if (!raw) {
      const backup = await this.#readBackup();
      if (backup) {
        raw = backup;
        usedBackup = true;
      }
    }

    const result = normalizeState(raw);
    this.#state = result.state;
    this.#initialized = true;
    this.#readOnly = !!result.futureVersion;
    const originalSchemaVersion = Number(raw?.schemaVersion) || 0;
    let loadSource = "empty";
    if (raw) {
      loadSource = usedBackup ? "backup" : "primary";
    }
    this.#loadReport = {
      source: loadSource,
      originalSchemaVersion,
      migratedFrom: result.migratedFrom,
      futureVersion: !!result.futureVersion,
      readOnly: this.#readOnly,
      dropped: result.dropped,
      recovered: !!primaryError && !!raw,
      corruptCopyPath,
      loadedAt: nowISOString(),
    };

    if (raw) {
      // Keep a known-good snapshot from the last clean startup. Saves update
      // this after writing the primary file.
      await this.#writeBackup(raw).catch(() => {});
    }

    if (raw && originalSchemaVersion < DEVSPACE_SCHEMA_VERSION) {
      await this.#preserveMigratedFile(raw, originalSchemaVersion);
    }

    if (!this.#readOnly) {
      const previousRecovery = { ...result.state.recovery };
      if (raw && previousRecovery.lastShutdownClean === false) {
        this.#state.recovery.crashCount = previousRecovery.crashCount + 1;
        this.#state.recovery.lastCrashAt = nowISOString();
        this.#state.recovery.needsRecovery = true;
      }
      this.#state.recovery.lastStartupAt = nowISOString();
      this.#state.recovery.lastShutdownClean = false;
      this.#shutdownClean = false;

      // The startup marker must reach disk before the window is usable so a
      // crash is detectable on the next launch. The initial save also writes
      // the upgraded schema.
      await this.saveNow().catch(() => {});
    }

    // Metadata is small, but project and snapshot changes must not be lost
    // during a normal browser shutdown. AsyncShutdown waits for this flush.
    lazy.AsyncShutdown.profileBeforeChange.addBlocker(
      "DEVSPACE: writing project metadata",
      () => this.flush()
    );
    return this.#state;
  }

  async #preserveCorruptFile(error) {
    try {
      const destination = profileFile(
        `state.corrupt-${this.#fileTimestamp()}.json`
      );
      await IOUtils.copy(this.#filePath, destination);
      console.error("DEVSPACE: preserved a corrupt state file", error);
      return destination;
    } catch {
      // If the file does not exist or cannot be copied, preserving the
      // previous backup is still the best recovery path.
      return null;
    }
  }

  async #preserveMigratedFile(raw, version) {
    try {
      await IOUtils.writeJSON(
        profileFile(
          `state.pre-migration-v${version}-${this.#fileTimestamp()}.json`
        ),
        raw,
        { tmpPath: `${this.#filePath}.migration.tmp` }
      );
    } catch (error) {
      console.error(
        "DEVSPACE: could not preserve the pre-migration state",
        error
      );
    }
  }

  #fileTimestamp() {
    return new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  }

  async #readBackup() {
    try {
      return await IOUtils.readJSON(this.#backupPath);
    } catch {
      return null;
    }
  }

  async #writeBackup(raw) {
    const dir = PathUtils.parent(this.#backupPath);
    await IOUtils.makeDirectory(dir, { ignoreExisting: true });
    await IOUtils.writeJSON(this.#backupPath, raw, {
      tmpPath: `${this.#backupPath}.tmp`,
    });
  }

  #queueSave(reason = "update", immediate = false) {
    this.#state.updatedAt = nowISOString();
    this.#notify(reason);

    if (immediate) {
      return this.saveNow(reason);
    }

    if (!this.#saveTask) {
      this.#saveTask = new lazy.DeferredTask(async () => {
        this.#saveTask = null;
        await this.saveNow(reason);
      }, SAVE_DELAY_MS);
      this.#saveTask.arm();
    } else {
      this.#saveTask.disarm();
      this.#saveTask.arm();
    }
    return Promise.resolve();
  }

  async saveNow() {
    if (!this.#initialized || this.#readOnly) {
      return;
    }
    const stateToWrite = clone(this.#state);
    this.#saveChain = this.#saveChain
      .catch(() => {})
      .then(async () => {
        try {
          const dir = PathUtils.parent(this.#filePath);
          await IOUtils.makeDirectory(dir, { ignoreExisting: true });
          await IOUtils.writeJSON(this.#filePath, stateToWrite, {
            tmpPath: `${this.#filePath}.tmp`,
          });
          // Keep the backup as the last successfully written state, not as a
          // copy of a primary file that may itself be corrupt.
          await this.#writeBackup(stateToWrite).catch(() => {});
          this.#lastSaveError = null;
        } catch (error) {
          this.#lastSaveError = error;
          console.error("DEVSPACE: failed to persist metadata", error);
        }
      });
    await this.#saveChain;
  }

  #notify(reason) {
    Services.obs.notifyObservers(null, DEVSPACE_STATE_CHANGED, reason);
  }

  getState() {
    return clone(this.#state);
  }

  getProjects() {
    return clone(this.#state.projects);
  }

  getActiveProjects() {
    return clone(this.#state.projects.filter(project => !project.archivedAt));
  }

  getArchivedProjects() {
    return clone(this.#state.projects.filter(project => !!project.archivedAt));
  }

  getProject(projectId) {
    const project = this.#state.projects.find(item => item.id === projectId);
    return project ? clone(project) : null;
  }

  getProjectByWorkspaceId(workspaceId) {
    const project = this.#state.projects.find(
      item => !item.archivedAt && item.workspaceId === workspaceId
    );
    return project ? clone(project) : null;
  }

  getActiveProject() {
    const project = this.getProject(this.#state.activeProjectId);
    return project && !project.archivedAt ? project : null;
  }

  setActiveProject(projectId) {
    if (projectId === null) {
      if (this.#state.activeProjectId !== null) {
        this.#state.activeProjectId = null;
        this.#queueSave("active-project");
      }
      return;
    }
    const project = this.#state.projects.find(item => item.id === projectId);
    if (
      !project ||
      project.archivedAt ||
      this.#state.activeProjectId === projectId
    ) {
      return;
    }
    this.#state.activeProjectId = projectId;
    project.lastOpenedAt = nowISOString();
    this.#queueSave("active-project");
  }

  getIdentities() {
    return clone(this.#state.identities);
  }

  getIdentity(identityId) {
    const identity = this.#state.identities.find(
      item => item.id === identityId
    );
    return identity ? clone(identity) : null;
  }

  getIdentityByContainerId(containerId) {
    const identity = this.#state.identities.find(
      item => item.containerId === containerId
    );
    return identity ? clone(identity) : null;
  }

  /**
   * Update the identity records from the browser's container service. The
   * container registry is authoritative; records for removed containers are
   * dropped and dangling project/resource references are cleared.
   *
   * @param {Array<{containerId: number, name: string, icon: string, color: string}>} containers
   */
  syncIdentities(containers) {
    let changed = false;
    const byContainer = new Map(
      this.#state.identities.map(identity => [identity.containerId, identity])
    );
    const seen = new Set();
    for (const container of containers) {
      const containerId = Number(container.containerId);
      if (!Number.isInteger(containerId) || containerId <= 0) {
        continue;
      }
      seen.add(containerId);
      let identity = byContainer.get(containerId);
      const name = trimText(container.name) || `Identity ${containerId}`;
      const icon = trimText(container.icon, 40) || "fingerprint";
      const color = trimText(container.color, 40) || "blue";
      if (!identity) {
        identity = {
          id: makeId(),
          name,
          icon,
          color,
          containerId,
          createdAt: nowISOString(),
          updatedAt: nowISOString(),
        };
        this.#state.identities.push(identity);
        changed = true;
        continue;
      }
      if (
        identity.name !== name ||
        identity.icon !== icon ||
        identity.color !== color
      ) {
        identity.name = name;
        identity.icon = icon;
        identity.color = color;
        identity.updatedAt = nowISOString();
        changed = true;
      }
    }

    const removed = this.#state.identities.filter(
      identity => !seen.has(identity.containerId)
    );
    if (removed.length) {
      const removedIds = new Set(removed.map(identity => identity.id));
      this.#state.identities = this.#state.identities.filter(identity =>
        seen.has(identity.containerId)
      );
      for (const project of this.#state.projects) {
        if (removedIds.has(project.defaultIdentityId)) {
          project.defaultIdentityId = null;
          project.updatedAt = nowISOString();
        }
      }
      for (const resource of this.#state.resources) {
        if (removedIds.has(resource.identityId)) {
          resource.identityId = null;
          resource.updatedAt = nowISOString();
        }
      }
      changed = true;
    }
    if (changed) {
      this.#queueSave("identities");
    }
  }

  #projectColorForIndex(index) {
    const colors = ["slate", "teal", "amber", "blue", "purple", "rose"];
    return colors[index % colors.length];
  }

  hasUserData(projectId) {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project) {
      return false;
    }
    return !!(
      project.description ||
      this.#state.resources.some(item => item.projectId === projectId) ||
      this.#state.snapshots.some(item => item.projectId === projectId) ||
      this.#state.parkedTabs.some(item => item.projectId === projectId) ||
      this.#state.recentResources.some(item => item.projectId === projectId)
    );
  }

  archiveProject(projectId, reason = "workspace-missing") {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project || project.archivedAt) {
      return null;
    }
    project.archivedAt = nowISOString();
    project.workspaceId = null;
    project.updatedAt = nowISOString();
    if (this.#state.activeProjectId === projectId) {
      this.#state.activeProjectId =
        this.#state.projects.find(
          item => !item.archivedAt && item.id !== projectId
        )?.id ?? null;
    }
    this.#queueSave(reason, true);
    return clone(project);
  }

  restoreProject(projectId, { workspaceId = null, defaultIdentityId } = {}) {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project || !project.archivedAt) {
      return null;
    }
    if (
      workspaceId &&
      this.#state.projects.some(
        item =>
          item.id !== projectId &&
          !item.archivedAt &&
          item.workspaceId === workspaceId
      )
    ) {
      throw new Error("That workspace is already assigned to a project.");
    }
    project.archivedAt = null;
    project.workspaceId = workspaceId;
    if (defaultIdentityId !== undefined) {
      project.defaultIdentityId = defaultIdentityId;
    }
    project.updatedAt = nowISOString();
    project.lastOpenedAt = nowISOString();
    this.#state.activeProjectId = project.id;
    this.#queueSave("project-restored", true);
    return clone(project);
  }

  /**
   * Reconcile linked projects against the live Zen workspace list. New native
   * workspaces are adopted; projects whose workspace disappeared are purged if
   * empty or archived if they hold user data.
   *
   * @param {Array<{uuid: string, name: string, icon?: string, containerTabId?: number}>} workspaces
   * @param {Map<number, {id: string}>} [identitiesByContainer]
   */
  reconcileWorkspaces(workspaces, identitiesByContainer = new Map()) {
    let changed = false;
    const workspaceIds = new Set();
    const adopted = [];
    const archived = [];
    const purged = [];
    let index = 0;
    for (const workspace of workspaces) {
      if (!workspace?.uuid) {
        continue;
      }
      workspaceIds.add(workspace.uuid);
      let project = this.#state.projects.find(
        item => !item.archivedAt && item.workspaceId === workspace.uuid
      );
      const workspaceName = trimText(workspace.name) || `Project ${index + 1}`;
      const workspaceIcon = normalizeProjectIcon(workspace.icon);
      const identity = identitiesByContainer.get(
        Number(workspace.containerTabId) || 0
      );
      if (!project) {
        project = normalizeProject({
          id: makeId(),
          name: workspaceName,
          description: "",
          icon: workspaceIcon,
          color: this.#projectColorForIndex(index),
          workspaceId: workspace.uuid,
          defaultIdentityId: identity?.id ?? null,
          createdAt: nowISOString(),
          updatedAt: nowISOString(),
          lastOpenedAt: nowISOString(),
        });
        this.#state.projects.push(project);
        adopted.push({ id: project.id, name: project.name });
        changed = true;
      } else {
        if (project.name !== workspaceName) {
          project.name = workspaceName;
          project.updatedAt = nowISOString();
          changed = true;
        }
        if (project.icon !== workspaceIcon) {
          project.icon = workspaceIcon;
          project.updatedAt = nowISOString();
          changed = true;
        }
        const defaultIdentityId = identity?.id ?? null;
        if (project.defaultIdentityId !== defaultIdentityId) {
          project.defaultIdentityId = defaultIdentityId;
          project.updatedAt = nowISOString();
          changed = true;
        }
      }
      index++;
    }

    for (const project of [...this.#state.projects]) {
      if (project.archivedAt) {
        if (project.workspaceId) {
          project.workspaceId = null;
          project.updatedAt = nowISOString();
          changed = true;
        }
        continue;
      }
      if (project.workspaceId && !workspaceIds.has(project.workspaceId)) {
        const id = project.id;
        const name = project.name;
        if (this.hasUserData(id)) {
          project.archivedAt = nowISOString();
          project.workspaceId = null;
          project.updatedAt = nowISOString();
          archived.push({ id, name });
        } else {
          this.#purgeProjectData(id);
          purged.push({ id, name });
        }
        changed = true;
      }
    }

    if (
      !this.#state.projects.some(
        project =>
          project.id === this.#state.activeProjectId && !project.archivedAt
      )
    ) {
      this.#state.activeProjectId =
        this.#state.projects.find(project => !project.archivedAt)?.id ?? null;
      changed = true;
    }

    if (changed) {
      this.#queueSave("workspaces");
    }
    return {
      projects: this.getProjects(),
      adopted,
      archived,
      purged,
    };
  }

  createProject({
    name,
    description = "",
    icon = "◆",
    color = "slate",
    workspaceId = null,
    defaultIdentityId = null,
  }) {
    const project = normalizeProject({
      id: makeId(),
      name,
      description,
      icon,
      color,
      workspaceId,
      defaultIdentityId,
      createdAt: nowISOString(),
      updatedAt: nowISOString(),
      lastOpenedAt: nowISOString(),
    });
    if (!project) {
      throw new Error("Could not create project.");
    }
    if (
      workspaceId &&
      this.#state.projects.some(
        item => !item.archivedAt && item.workspaceId === workspaceId
      )
    ) {
      throw new Error("That workspace is already assigned to a project.");
    }
    this.#state.projects.push(project);
    this.#state.activeProjectId = project.id;
    this.#queueSave("project-created", true);
    return clone(project);
  }

  updateProject(projectId, patch) {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project) {
      return null;
    }
    if (
      Object.hasOwn(patch, "workspaceId") &&
      patch.workspaceId &&
      this.#state.projects.some(
        item =>
          item.id !== projectId &&
          !item.archivedAt &&
          item.workspaceId === patch.workspaceId
      )
    ) {
      throw new Error("That workspace is already assigned to a project.");
    }
    const merged = normalizeProject({
      ...project,
      ...patch,
      id: project.id,
      createdAt: project.createdAt,
      updatedAt: nowISOString(),
    });
    if (!merged) {
      return null;
    }
    Object.assign(project, merged);
    this.#queueSave("project-updated");
    return clone(project);
  }

  #purgeProjectData(projectId) {
    this.#state.projects = this.#state.projects.filter(
      item => item.id !== projectId
    );
    this.#state.resources = this.#state.resources.filter(
      item => item.projectId !== projectId
    );
    this.#state.snapshots = this.#state.snapshots.filter(
      item => item.projectId !== projectId
    );
    this.#state.parkedTabs = this.#state.parkedTabs.filter(
      item => item.projectId !== projectId
    );
    this.#state.recentResources = this.#state.recentResources.filter(
      item => item.projectId !== projectId
    );
    if (this.#state.activeProjectId === projectId) {
      this.#state.activeProjectId =
        this.#state.projects.find(item => !item.archivedAt)?.id ?? null;
    }
  }

  deleteProject(projectId) {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project) {
      return false;
    }
    this.#purgeProjectData(projectId);
    this.#queueSave("project-deleted", true);
    return true;
  }

  clearProjectData(projectId) {
    const project = this.#state.projects.find(item => item.id === projectId);
    if (!project) {
      return false;
    }
    this.#state.resources = this.#state.resources.filter(
      item => item.projectId !== projectId
    );
    this.#state.snapshots = this.#state.snapshots.filter(
      item => item.projectId !== projectId
    );
    this.#state.parkedTabs = this.#state.parkedTabs.filter(
      item => item.projectId !== projectId
    );
    this.#state.recentResources = this.#state.recentResources.filter(
      item => item.projectId !== projectId
    );
    project.description = "";
    project.updatedAt = nowISOString();
    this.#queueSave("project-data-cleared", true);
    return true;
  }

  getResources(projectId = null) {
    const resources = projectId
      ? this.#state.resources.filter(item => item.projectId === projectId)
      : this.#state.resources;
    return clone(sortResources(resources));
  }

  getResource(projectId, resourceId) {
    const resource = this.#state.resources.find(
      item => item.id === resourceId && item.projectId === projectId
    );
    return resource ? clone(resource) : null;
  }

  addResource(projectId, data) {
    if (!this.#state.projects.some(item => item.id === projectId)) {
      throw new Error("Project not found.");
    }
    const validated = validateResourceUrl(data.url);
    if (!validated.ok) {
      throw new Error(validated.reason);
    }
    const projectResources = this.#state.resources.filter(
      item => item.projectId === projectId
    );
    if (projectResources.length >= 250) {
      throw new Error("This project has reached its resource limit.");
    }
    const resource = normalizeResource(
      {
        id: makeId(),
        projectId,
        name: data.name,
        url: validated.url,
        category: data.category,
        icon: data.icon,
        identityId: data.identityId,
        pinned: data.pinned,
        sortOrder: projectResources.length,
        createdAt: nowISOString(),
        updatedAt: nowISOString(),
      },
      projectId
    );
    if (!resource) {
      throw new Error("Could not add resource.");
    }
    this.#state.resources.push(resource);
    this.#queueSave("resource-added", true);
    return clone(resource);
  }

  updateResource(projectId, resourceId, patch) {
    const resource = this.#state.resources.find(
      item => item.id === resourceId && item.projectId === projectId
    );
    if (!resource) {
      return null;
    }
    if (Object.hasOwn(patch, "url")) {
      const validated = validateResourceUrl(patch.url);
      if (!validated.ok) {
        throw new Error(validated.reason);
      }
      patch = { ...patch, url: validated.url };
    }
    const merged = normalizeResource(
      {
        ...resource,
        ...patch,
        id: resource.id,
        projectId,
        createdAt: resource.createdAt,
        updatedAt: nowISOString(),
      },
      projectId
    );
    if (!merged) {
      throw new Error("Could not update resource.");
    }
    Object.assign(resource, merged);
    this.#queueSave("resource-updated");
    return clone(resource);
  }

  removeResource(projectId, resourceId) {
    const before = this.#state.resources.length;
    this.#state.resources = this.#state.resources.filter(
      item => !(item.id === resourceId && item.projectId === projectId)
    );
    if (this.#state.resources.length === before) {
      return false;
    }
    this.#state.recentResources = this.#state.recentResources.filter(
      item => item.id !== resourceId
    );
    this.#queueSave("resource-removed", true);
    return true;
  }

  reorderResources(projectId, orderedIds) {
    const resources = this.#state.resources.filter(
      item => item.projectId === projectId
    );
    const byId = new Map(resources.map(item => [item.id, item]));
    let order = 0;
    for (const id of orderedIds) {
      const resource = byId.get(id);
      if (!resource) {
        continue;
      }
      resource.sortOrder = order++;
      resource.updatedAt = nowISOString();
      byId.delete(id);
    }
    for (const resource of byId.values()) {
      resource.sortOrder = order++;
      resource.updatedAt = nowISOString();
    }
    this.#queueSave("resources-reordered");
    return this.getResources(projectId);
  }

  recordResourceOpen(projectId, resourceId) {
    if (!this.getResource(projectId, resourceId)) {
      return;
    }
    this.#state.recentResources = [
      { id: resourceId, projectId, openedAt: nowISOString() },
      ...this.#state.recentResources.filter(
        item => !(item.id === resourceId && item.projectId === projectId)
      ),
    ].slice(0, MAX_RECENT_RESOURCES);
    this.#queueSave("resource-opened");
  }

  getRecentResources(projectId = null) {
    const entries = projectId
      ? this.#state.recentResources.filter(item => item.projectId === projectId)
      : this.#state.recentResources;
    const resources = [];
    for (const entry of entries) {
      const resource = this.#state.resources.find(
        item => item.id === entry.id && item.projectId === entry.projectId
      );
      if (resource) {
        resources.push({ ...clone(resource), openedAt: entry.openedAt });
      }
    }
    return resources;
  }

  addSnapshot(projectId, workspaceId, tabs) {
    const snapshot = normalizeSnapshot({
      id: makeId(),
      projectId,
      workspaceId,
      tabs,
      createdAt: nowISOString(),
      updatedAt: nowISOString(),
    });
    if (!snapshot) {
      return null;
    }
    const projectSnapshots = this.#state.snapshots.filter(
      item => item.projectId === projectId
    );
    if (projectSnapshots.length >= MAX_SNAPSHOTS_PER_PROJECT) {
      const oldest = projectSnapshots.sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
      )[0];
      this.#state.snapshots = this.#state.snapshots.filter(
        item => item.id !== oldest.id
      );
    }
    this.#state.snapshots.push(snapshot);
    this.#queueSave("snapshot-saved", true);
    return clone(snapshot);
  }

  getSnapshots(projectId) {
    return clone(
      this.#state.snapshots
        .filter(item => item.projectId === projectId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    );
  }

  getLatestSnapshot(projectId) {
    return this.getSnapshots(projectId)[0] ?? null;
  }

  removeSnapshot(snapshotId) {
    const before = this.#state.snapshots.length;
    this.#state.snapshots = this.#state.snapshots.filter(
      item => item.id !== snapshotId
    );
    if (this.#state.snapshots.length === before) {
      return false;
    }
    this.#queueSave("snapshot-removed", true);
    return true;
  }

  parkTab(projectId, tab) {
    const parked = normalizeParkedTab({
      ...tab,
      id: makeId(),
      projectId,
      createdAt: nowISOString(),
    });
    if (!parked) {
      throw new Error("This tab cannot be parked.");
    }
    this.#state.parkedTabs.unshift(parked);
    this.#state.parkedTabs = this.#state.parkedTabs.slice(0, MAX_PARKED_TABS);
    this.#queueSave("tab-parked", true);
    return clone(parked);
  }

  getParkedTabs(projectId = null) {
    return clone(
      projectId
        ? this.#state.parkedTabs.filter(item => item.projectId === projectId)
        : this.#state.parkedTabs
    );
  }

  removeParkedTab(parkedId) {
    const before = this.#state.parkedTabs.length;
    this.#state.parkedTabs = this.#state.parkedTabs.filter(
      item => item.id !== parkedId
    );
    if (this.#state.parkedTabs.length === before) {
      return false;
    }
    this.#queueSave("parked-tab-removed");
    return true;
  }

  getSettings() {
    return clone(this.#state.settings);
  }

  updateSettings(patch) {
    this.#state.settings = normalizeSettings({
      ...this.#state.settings,
      ...patch,
    });
    this.#queueSave("settings");
    return this.getSettings();
  }

  getSchemaVersion() {
    return DEVSPACE_SCHEMA_VERSION;
  }

  getLoadReport() {
    return clone(
      this.#loadReport ?? {
        source: "empty",
        originalSchemaVersion: 0,
        migratedFrom: null,
        futureVersion: false,
        readOnly: false,
        dropped: { resources: 0, snapshots: 0, projects: 0 },
        recovered: false,
        corruptCopyPath: null,
        loadedAt: nowISOString(),
      }
    );
  }

  getRecoveryInfo() {
    return {
      ...clone(this.#state.recovery),
      shutdownClean: this.#shutdownClean,
      readOnly: this.#readOnly,
      load: this.getLoadReport(),
    };
  }

  markCleanShutdown() {
    if (!this.#initialized || this.#readOnly) {
      return;
    }
    this.#shutdownClean = true;
    this.#state.recovery.lastShutdownClean = true;
    this.#state.recovery.lastShutdownAt = nowISOString();
    this.#state.recovery.needsRecovery = false;
    this.#queueSave("clean-shutdown");
  }

  dismissRecovery() {
    if (!this.#state.recovery.needsRecovery) {
      return false;
    }
    this.#state.recovery.needsRecovery = false;
    this.#state.recovery.lastRecoveryAt = nowISOString();
    this.#queueSave("recovery-dismissed");
    return true;
  }

  exportState() {
    const state = clone(this.#state);
    delete state.recovery;
    return {
      format: "devspace-state",
      schemaVersion: DEVSPACE_SCHEMA_VERSION,
      exportedAt: nowISOString(),
      state,
    };
  }

  async importState(raw) {
    if (this.#readOnly) {
      throw new Error(
        "This DEVSPACE profile was written by a newer schema and is read-only."
      );
    }
    const payload = raw?.state ?? raw?.data ?? raw;
    const result = normalizeState(payload);
    if (result.futureVersion) {
      throw new Error(
        "This file was written by a newer DEVSPACE schema. Update DEVSPACE before importing it."
      );
    }
    if (!result.state.projects.length && payload?.projects?.length) {
      throw new Error("No valid projects were found in this DEVSPACE file.");
    }
    await this.#writeCurrentStateBackup("before-import");
    this.#state = result.state;
    this.#state.recovery = normalizeRecovery({});
    this.#state.recovery.lastStartupAt = nowISOString();
    this.#state.recovery.lastShutdownClean = false;
    this.#state.updatedAt = nowISOString();
    this.#initialized = true;
    this.#loadReport = {
      source: "import",
      originalSchemaVersion: Number(raw?.schemaVersion) || 0,
      migratedFrom: result.migratedFrom,
      futureVersion: false,
      readOnly: false,
      dropped: result.dropped,
      recovered: false,
      corruptCopyPath: null,
      loadedAt: nowISOString(),
    };
    this.#notify("state-imported");
    await this.saveNow();
    return {
      projects: this.#state.projects.length,
      resources: this.#state.resources.length,
      identities: this.#state.identities.length,
      snapshots: this.#state.snapshots.length,
      parkedTabs: this.#state.parkedTabs.length,
      migratedFrom: result.migratedFrom,
      dropped: result.dropped,
    };
  }

  async resetState() {
    if (this.#readOnly) {
      throw new Error(
        "This DEVSPACE profile was written by a newer schema and is read-only."
      );
    }
    await this.#writeCurrentStateBackup("before-reset");
    this.#state = createDefaultState();
    this.#state.recovery.lastStartupAt = nowISOString();
    this.#state.recovery.lastShutdownClean = false;
    this.#state.recovery.lastRecoveryAt = nowISOString();
    this.#state.updatedAt = nowISOString();
    this.#initialized = true;
    this.#loadReport = {
      source: "reset",
      originalSchemaVersion: null,
      migratedFrom: null,
      futureVersion: false,
      readOnly: false,
      dropped: { resources: 0, snapshots: 0, projects: 0 },
      recovered: false,
      corruptCopyPath: null,
      loadedAt: nowISOString(),
    };
    this.#notify("state-reset");
    await this.saveNow();
  }

  async recoverFromBackup() {
    const raw = await this.#readBackup();
    if (!raw) {
      throw new Error("No DEVSPACE backup was found.");
    }
    return this.importState(raw);
  }

  async #writeCurrentStateBackup(prefix) {
    try {
      await IOUtils.writeJSON(
        profileFile(`${prefix}-${this.#fileTimestamp()}.json`),
        clone(this.#state),
        { tmpPath: `${this.#filePath}.${prefix}.tmp` }
      );
    } catch (error) {
      console.error("DEVSPACE: could not preserve the current state", error);
    }
  }

  async flush() {
    if (this.#saveTask) {
      this.#saveTask.disarm();
      this.#saveTask = null;
    }
    await this.saveNow();
  }
}

let storeInstance = null;

export function getDevSpaceStore() {
  if (!storeInstance) {
    storeInstance = new DevSpaceStore();
  }
  return storeInstance;
}
