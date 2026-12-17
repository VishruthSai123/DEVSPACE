/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const ICONS = {
  sparkles: "chrome://browser/skin/zen-icons/sparkles.svg",
  close: "chrome://browser/skin/zen-icons/close.svg",
  plus: "chrome://browser/skin/zen-icons/plus.svg",
  send: "chrome://browser/skin/zen-icons/arrow-up.svg",
  stop: "chrome://browser/skin/zen-icons/media-pause.svg",
  reload: "chrome://browser/skin/zen-icons/reload.svg",
  settings: "chrome://browser/skin/zen-icons/settings.svg",
  folder: "chrome://browser/skin/zen-icons/folder.svg",
  link: "chrome://browser/skin/zen-icons/link.svg",
  check: "chrome://browser/skin/zen-icons/check.svg",
  chevron: "chrome://browser/skin/zen-icons/arrow-down.svg",
  menu: "chrome://browser/skin/zen-icons/menu.svg",
  mic: "chrome://browser/skin/zen-icons/microphone.svg",
  micBlocked: "chrome://browser/skin/zen-icons/microphone-blocked.svg",
};

const VIEW_TITLES = {
  activity: "Plan & activity",
  context: "Context",
  settings: "AI settings",
  history: "History",
  receipts: "Receipts & checkpoints",
  memory: "Project memory",
  audit: "Audit log",
};

const MODEL_SUGGESTIONS = {
  "claude-code": ["default", "sonnet", "opus", "haiku"],
  codex: ["default", "gpt-5.2-codex", "gpt-5.1-codex", "gpt-5-codex", "gpt-5"],
};

const PANEL_MARKUP = `
  <aside class="devspace-ai-panel" role="complementary" aria-label="DEVSPACE AI">
    <header class="devspace-ai-header">
      <div class="devspace-ai-identity">
        <span class="devspace-ai-mark" aria-hidden="true">
          <img class="devspace-ai-mark-icon" src="${ICONS.sparkles}" alt="" />
        </span>
        <span class="devspace-ai-identity-text">
          <strong>DEVSPACE AI</strong>
          <small>Browser agent</small>
        </span>
      </div>
      <div class="devspace-ai-header-actions">
        <span class="devspace-ai-status-pill" id="devspace-ai-status-pill">
          <span class="devspace-ai-dot" id="devspace-ai-dot"></span>
          <span id="devspace-ai-status">Ready</span>
        </span>
        <button class="devspace-ai-icon-button" data-ai-action="new-task" title="New task" aria-label="New task">
          <img class="devspace-ai-icon" src="${ICONS.plus}" alt="" />
        </button>
        <button class="devspace-ai-icon-button" data-ai-action="toggle-menu" title="Menu" aria-label="Menu" aria-haspopup="menu" aria-expanded="false">
          <img class="devspace-ai-icon" src="${ICONS.menu}" alt="" />
        </button>
        <button class="devspace-ai-icon-button" data-ai-action="close" title="Close AI panel" aria-label="Close AI panel">
          <img class="devspace-ai-icon" src="${ICONS.close}" alt="" />
        </button>
      </div>
      <div class="devspace-ai-menu" id="devspace-ai-menu" role="menu" hidden>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="activity">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.sparkles}" alt="" /></span>
          <span><strong>Plan &amp; activity</strong><small>Steps and tool calls</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="context">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.link}" alt="" /></span>
          <span><strong>Context &amp; sites</strong><small>Page, project, allowed sites</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="settings">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.settings}" alt="" /></span>
          <span><strong>AI settings</strong><small>Providers, models, limits</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="history">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.reload}" alt="" /></span>
          <span><strong>History</strong><small>Resume a recent task</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="receipts">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.check}" alt="" /></span>
          <span><strong>Receipts &amp; checkpoints</strong><small>Proof and resumable pauses</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="memory">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.folder}" alt="" /></span>
          <span><strong>Project memory</strong><small>Search cited local context</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-view-target="audit">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.check}" alt="" /></span>
          <span><strong>Audit log</strong><small>Export or clear actions</small></span>
          <img class="devspace-ai-menu-chevron" src="${ICONS.chevron}" alt="" />
        </button>
        <div class="devspace-ai-menu-divider"></div>
        <button class="devspace-ai-menu-item" role="menuitem" data-ai-action="open-data-folder">
          <span class="devspace-ai-menu-icon"><img class="devspace-ai-icon" src="${ICONS.folder}" alt="" /></span>
          <span><strong>Open data folder</strong><small>Settings, audit, and history</small></span>
        </button>
      </div>
    </header>
    <button class="devspace-ai-context-strip" data-ai-view-target="context" title="Open context" aria-label="Open context">
      <img class="devspace-ai-context-link" src="${ICONS.link}" alt="" />
      <span class="devspace-ai-context-text">
        <strong id="devspace-ai-project">No project</strong>
        <small id="devspace-ai-tab">No active tab</small>
      </span>
      <img class="devspace-ai-context-chevron" src="${ICONS.chevron}" alt="" />
    </button>
    <div class="devspace-ai-modebar" id="devspace-ai-modebar">
      <div class="devspace-ai-mode-switch" role="tablist" aria-label="Agent mode">
        <button type="button" class="devspace-ai-mode-button is-active" data-ai-mode="agent" role="tab" aria-selected="true">Agent</button>
        <button type="button" class="devspace-ai-mode-button" data-ai-mode="voice" role="tab" aria-selected="false">Voice</button>
      </div>
      <span class="devspace-ai-voice-route" id="devspace-ai-voice-route" hidden>Local speech</span>
      <button type="button" class="devspace-ai-voice-toggle" id="devspace-ai-voice-toggle" data-ai-action="voice-toggle" title="Start voice listening" hidden>
        <img class="devspace-ai-icon" id="devspace-ai-voice-toggle-icon" src="${ICONS.mic}" alt="" />
        <span id="devspace-ai-voice-toggle-label">Listen</span>
      </button>
    </div>
    <div class="devspace-ai-sheet-header" id="devspace-ai-sheet-header" hidden>
      <button class="devspace-ai-sheet-back" data-ai-action="back-to-chat" title="Back to chat" aria-label="Back to chat">
        <img class="devspace-ai-icon devspace-ai-back-icon" src="${ICONS.chevron}" alt="" />
      </button>
      <strong id="devspace-ai-sheet-title">Context</strong>
      <span class="devspace-ai-sheet-spacer"></span>
    </div>
    <div class="devspace-ai-body">
      <section class="devspace-ai-view" data-ai-view="chat">
        <div class="devspace-ai-transcript" id="devspace-ai-transcript" aria-live="polite"></div>
        <div class="devspace-ai-empty" id="devspace-ai-empty">
          <span class="devspace-ai-empty-mark" aria-hidden="true">
            <img class="devspace-ai-empty-icon" src="${ICONS.sparkles}" alt="" />
          </span>
          <strong>What should I browse for you?</strong>
          <p>Give me a task, a URL, or pick a quick start.</p>
          <div class="devspace-ai-quickstarts">
            <button data-ai-suggestion="Summarize this page in a few clear points.">
              <span class="devspace-ai-quickstart-icon"><img class="devspace-ai-icon" src="${ICONS.link}" alt="" /></span>
              <span class="devspace-ai-quickstart-copy"><strong>Research this page</strong><small>Summarize what is here.</small></span>
              <img class="devspace-ai-quickstart-chevron" src="${ICONS.chevron}" alt="" />
            </button>
            <button data-ai-suggestion="List the main actions and controls on this page.">
              <span class="devspace-ai-quickstart-icon"><img class="devspace-ai-icon" src="${ICONS.sparkles}" alt="" /></span>
              <span class="devspace-ai-quickstart-copy"><strong>Find the main actions</strong><small>Buttons, links, and forms.</small></span>
              <img class="devspace-ai-quickstart-chevron" src="${ICONS.chevron}" alt="" />
            </button>
            <button data-ai-suggestion="Extract the main structured data from this page as a table.">
              <span class="devspace-ai-quickstart-icon"><img class="devspace-ai-icon" src="${ICONS.folder}" alt="" /></span>
              <span class="devspace-ai-quickstart-copy"><strong>Extract structured data</strong><small>Turn the page into a table.</small></span>
              <img class="devspace-ai-quickstart-chevron" src="${ICONS.chevron}" alt="" />
            </button>
          </div>
          <div class="devspace-ai-setup" id="devspace-ai-setup" hidden>
            <strong>Set up an engine</strong>
            <p id="devspace-ai-setup-text"></p>
            <div class="devspace-ai-setup-actions">
              <button class="devspace-ai-button" data-ai-action="refresh-engines">Check again</button>
              <button class="devspace-ai-button" data-ai-view-target="settings">AI settings</button>
            </div>
          </div>
        </div>
        <div class="devspace-ai-takeover" id="devspace-ai-takeover" hidden>
          <span class="devspace-ai-takeover-dot" aria-hidden="true"></span>
          <span class="devspace-ai-takeover-text">Agent is controlling this tab</span>
          <button class="devspace-ai-button devspace-ai-button-small devspace-ai-takeover-button" data-ai-action="take-over" title="Stop the agent and control the page yourself">Take over</button>
        </div>
        <div class="devspace-ai-approval" id="devspace-ai-approval" hidden>
          <div class="devspace-ai-approval-head">
            <span class="devspace-ai-approval-dot" aria-hidden="true"></span>
            <strong>Approval needed</strong>
          </div>
          <p id="devspace-ai-approval-reason"></p>
          <div class="devspace-ai-approval-meta">
            <span id="devspace-ai-approval-domain"></span>
            <span class="devspace-ai-approval-badge" id="devspace-ai-approval-sensitive" hidden>Sensitive</span>
          </div>
          <code id="devspace-ai-approval-target"></code>
          <div class="devspace-ai-approval-actions">
            <button class="devspace-ai-button devspace-ai-button-primary" data-ai-approval="allow">Allow once</button>
            <button class="devspace-ai-button" data-ai-approval="allow_task">Always this action</button>
            <button class="devspace-ai-button" data-ai-approval="allow_domain">Always this site</button>
            <button class="devspace-ai-button" data-ai-approval="deny">Deny</button>
          </div>
        </div>
        <div class="devspace-ai-handoff" id="devspace-ai-handoff" hidden>
          <div class="devspace-ai-approval-head">
            <span class="devspace-ai-approval-dot" aria-hidden="true"></span>
            <strong>Human step needed</strong>
          </div>
          <p id="devspace-ai-handoff-reason"></p>
          <div class="devspace-ai-approval-meta">
            <span id="devspace-ai-handoff-origin"></span>
            <span class="devspace-ai-approval-badge">Private</span>
          </div>
          <code id="devspace-ai-handoff-field"></code>
          <div class="devspace-ai-approval-actions">
            <button class="devspace-ai-button devspace-ai-button-primary" data-ai-handoff="take_over">Take over</button>
            <button class="devspace-ai-button" data-ai-handoff="hand_back" hidden>Hand back</button>
            <button class="devspace-ai-button" data-ai-handoff="cancel">Cancel task</button>
          </div>
        </div>
        <div class="devspace-ai-voice-status" id="devspace-ai-voice-status" hidden>
          <span class="devspace-ai-voice-dot" aria-hidden="true"></span>
          <div class="devspace-ai-voice-status-text">
            <strong id="devspace-ai-voice-status-label">Voice ready</strong>
            <span id="devspace-ai-voice-partial"></span>
          </div>
        </div>
        <div class="devspace-ai-composer">
          <textarea id="devspace-ai-input" rows="1" placeholder="Message the agent…"></textarea>
          <div class="devspace-ai-composer-row">
            <div class="devspace-ai-composer-controls">
              <label class="devspace-ai-control devspace-ai-control-engine" title="Provider">
                <span class="devspace-ai-provider-dot" id="devspace-ai-provider-dot"></span>
                <select id="devspace-ai-engine-select" aria-label="AI provider"></select>
                <img class="devspace-ai-control-chevron" src="${ICONS.chevron}" alt="" />
              </label>
              <label class="devspace-ai-control devspace-ai-control-model" title="Model">
                <input id="devspace-ai-model" list="devspace-ai-model-options" placeholder="Auto" aria-label="Model" />
                <datalist id="devspace-ai-model-options"></datalist>
              </label>
              <label class="devspace-ai-control devspace-ai-control-mode" title="Action approval">
                <select id="devspace-ai-mode" aria-label="Action approval mode">
                  <option value="ask">Ask</option>
                  <option value="auto">Auto</option>
                  <option value="readonly">Read-only</option>
                </select>
                <img class="devspace-ai-control-chevron" src="${ICONS.chevron}" alt="" />
              </label>
            </div>
            <button class="devspace-ai-send" data-ai-action="send" title="Send" aria-label="Send">
              <img class="devspace-ai-icon" src="${ICONS.send}" alt="" />
            </button>
            <button class="devspace-ai-stop" data-ai-action="stop" title="Stop" aria-label="Stop" hidden>
              <img class="devspace-ai-icon" src="${ICONS.stop}" alt="" />
            </button>
          </div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="activity" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-plan-heading">Plan</div>
          <div class="devspace-ai-plan" id="devspace-ai-plan"></div>
          <div class="devspace-ai-plan-empty" id="devspace-ai-plan-empty">No plan shared by this engine.</div>
          <div class="devspace-ai-activity-heading">Actions</div>
          <div class="devspace-ai-activity" id="devspace-ai-activity"></div>
          <div class="devspace-ai-activity-empty" id="devspace-ai-activity-empty">No actions yet.</div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="context" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-sheet-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="refresh-context">Refresh context</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="refresh-engines">Check engines</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="open-data-folder">Data folder</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="clear-task">Clear task</button>
          </div>
          <p class="devspace-ai-policy-note" id="devspace-ai-policy-note">Auto approves non-sensitive actions on the starting site and allowed sites. Denied sites are blocked from the agent. Uploads, downloads, resource opens, snapshots, tab changes, and sensitive fields still ask; screenshots redact sensitive fields.</p>
          <div class="devspace-ai-domain-editor">
            <div class="devspace-ai-domain-heading">Site policies</div>
            <div class="devspace-ai-domain-add">
              <input id="devspace-ai-domain-input" type="text" placeholder="https://example.com" aria-label="Site origin" />
            </div>
            <div class="devspace-ai-policy-controls">
              <label class="devspace-ai-policy-field" title="Allow actions or block the site">
                <span>Action</span>
                <select id="devspace-ai-policy-decision" aria-label="Site policy action">
                  <option value="allow">Allow</option>
                  <option value="deny">Deny</option>
                </select>
              </label>
              <label class="devspace-ai-policy-field" title="Session policies clear when DEVSPACE closes">
                <span>Scope</span>
                <select id="devspace-ai-policy-scope" aria-label="Site policy scope">
                  <option value="persistent">Always</option>
                  <option value="session">This session</option>
                </select>
              </label>
              <button class="devspace-ai-button" data-ai-action="add-domain">Add</button>
            </div>
            <div class="devspace-ai-domain-list" id="devspace-ai-domain-list"></div>
          </div>
          <div class="devspace-ai-context-list" id="devspace-ai-context-list"></div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="settings" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-sheet-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="refresh-engines">Check providers</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="open-data-folder">Data folder</button>
          </div>
          <div class="devspace-ai-settings-section">
            <div class="devspace-ai-settings-heading">
              <strong>Provider setup</strong>
              <small>Bring your own signed-in CLI. No DEVSPACE account and no stored API keys.</small>
            </div>
            <label class="devspace-ai-settings-field">
              <span>Provider</span>
              <select id="devspace-ai-settings-engine" aria-label="Provider to configure"></select>
            </label>
            <div class="devspace-ai-provider-detail" id="devspace-ai-provider-detail"></div>
            <div class="devspace-ai-settings-row">
              <label class="devspace-ai-settings-field">
                <span>Custom binary or URL</span>
                <input id="devspace-ai-provider-path" type="text" placeholder="Auto-detect" spellcheck="false" />
              </label>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="save-provider-path">Use</button>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="clear-provider-path">Auto</button>
            </div>
            <label class="devspace-ai-settings-toggle">
              <input id="devspace-ai-provider-disabled" type="checkbox" />
              <span>Disable this provider</span>
            </label>
            <p class="devspace-ai-settings-note" id="devspace-ai-provider-note"></p>
          </div>
          <div class="devspace-ai-settings-section" id="devspace-ai-voice-settings">
            <div class="devspace-ai-settings-heading">
              <strong>Voice browser agent</strong>
              <small>Local Whisper and microphone control. Audio stays in memory and is sent only to your loopback speech endpoint.</small>
            </div>
            <div class="devspace-ai-provider-detail" id="devspace-ai-voice-detail"></div>
            <div class="devspace-ai-settings-grid">
              <label class="devspace-ai-settings-field">
                <span>Input mode</span>
                <select id="devspace-ai-voice-inputmode" aria-label="Voice input mode">
                  <option value="push-to-talk">Push to talk</option>
                  <option value="hands-free">Hands-free</option>
                </select>
              </label>
              <label class="devspace-ai-settings-field">
                <span>Language</span>
                <input id="devspace-ai-voice-language" type="text" placeholder="auto" spellcheck="false" />
              </label>
            </div>
            <div class="devspace-ai-settings-row">
              <label class="devspace-ai-settings-field devspace-ai-settings-field-wide">
                <span>Local Whisper endpoint</span>
                <input id="devspace-ai-voice-endpoint" type="text" placeholder="http://127.0.0.1:8178" spellcheck="false" />
              </label>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="save-voice-settings">Save</button>
            </div>
            <label class="devspace-ai-settings-toggle">
              <input id="devspace-ai-voice-consent" type="checkbox" />
              <span>Allow microphone capture when I start listening</span>
            </label>
            <p class="devspace-ai-settings-note" id="devspace-ai-voice-note"></p>
          </div>
          <div class="devspace-ai-settings-section">
            <div class="devspace-ai-settings-heading">
              <strong>Model &amp; reasoning</strong>
              <small>The model applies to new tasks. Leave it empty to use the provider default.</small>
            </div>
            <label class="devspace-ai-settings-field">
              <span>Model</span>
              <input id="devspace-ai-settings-model" list="devspace-ai-settings-model-options" type="text" placeholder="Auto" spellcheck="false" />
              <datalist id="devspace-ai-settings-model-options"></datalist>
            </label>
            <label class="devspace-ai-settings-field">
              <span>Reasoning level</span>
              <select id="devspace-ai-settings-reasoning" aria-label="Reasoning level"></select>
            </label>
            <p class="devspace-ai-settings-note" id="devspace-ai-settings-capabilities"></p>
          </div>
          <div class="devspace-ai-settings-section">
            <div class="devspace-ai-settings-heading">
              <strong>Task limits</strong>
              <small>These replace the old hardcoded limits. They apply to new tasks and follow the local harness.</small>
            </div>
            <div class="devspace-ai-settings-grid">
              <label class="devspace-ai-settings-field">
                <span>Browser tool calls</span>
                <input id="devspace-ai-limit-maxToolCalls" data-limit-key="maxToolCalls" type="number" min="1" max="500" step="1" />
              </label>
              <label class="devspace-ai-settings-field">
                <span>Task time (minutes)</span>
                <input id="devspace-ai-limit-taskTimeoutMinutes" data-limit-key="taskTimeoutMinutes" type="number" min="1" max="180" step="1" />
              </label>
              <label class="devspace-ai-settings-field">
                <span>Model turns</span>
                <input id="devspace-ai-limit-maxModelTurns" data-limit-key="maxModelTurns" type="number" min="1" max="200" step="1" />
              </label>
              <label class="devspace-ai-settings-field">
                <span>Batch steps</span>
                <input id="devspace-ai-limit-batchMaxSteps" data-limit-key="batchMaxSteps" type="number" min="1" max="100" step="1" />
              </label>
              <label class="devspace-ai-settings-field">
                <span>Parallel URLs</span>
                <input id="devspace-ai-limit-parallelReadUrls" data-limit-key="parallelReadUrls" type="number" min="1" max="8" step="1" />
              </label>
              <label class="devspace-ai-settings-field">
                <span>Parallel workers</span>
                <input id="devspace-ai-limit-parallelReadConcurrency" data-limit-key="parallelReadConcurrency" type="number" min="1" max="4" step="1" />
              </label>
            </div>
            <div class="devspace-ai-settings-actions">
              <button class="devspace-ai-button devspace-ai-button-primary" data-ai-action="save-limits">Save limits</button>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="reset-limits">Restore defaults</button>
            </div>
            <p class="devspace-ai-settings-note" id="devspace-ai-settings-limit-note"></p>
          </div>
          <div class="devspace-ai-settings-section">
            <div class="devspace-ai-settings-heading">
              <strong>Custom ACP engines</strong>
              <small>Run any local agent CLI that speaks ACP over stdio. Sign in with its own CLI first.</small>
            </div>
            <div class="devspace-ai-custom-engines" id="devspace-ai-custom-engines"></div>
            <div class="devspace-ai-settings-row">
              <label class="devspace-ai-settings-field">
                <span>Name</span>
                <input id="devspace-ai-custom-label" type="text" placeholder="My Agent" />
              </label>
              <label class="devspace-ai-settings-field devspace-ai-settings-field-wide">
                <span>Command</span>
                <input id="devspace-ai-custom-command" type="text" placeholder="my-agent acp" spellcheck="false" />
              </label>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="add-custom-engine">Add</button>
            </div>
            <p class="devspace-ai-settings-note">The command is launched locally with the task workspace as its working directory. No shell interpolation is used.</p>
          </div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="history" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-sheet-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="clear-history">Clear history</button>
          </div>
          <div class="devspace-ai-history" id="devspace-ai-history"></div>
          <div class="devspace-ai-history-empty" id="devspace-ai-history-empty">No tasks yet.</div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="memory" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-sheet-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="export-memory">Export memory</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="delete-memory">Delete project memory</button>
          </div>
          <div class="devspace-ai-domain-add">
            <input id="devspace-ai-memory-query" type="text" placeholder="Search this project…" aria-label="Memory search" />
            <button class="devspace-ai-button" data-ai-action="search-memory">Search</button>
          </div>
          <p class="devspace-ai-policy-note">Local only. Results are strictly scoped to the active project and cite their source URL and timestamp.</p>
          <div class="devspace-ai-history" id="devspace-ai-memory"></div>
          <div class="devspace-ai-history-empty" id="devspace-ai-memory-empty">Search project memory to see cited sources.</div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="receipts" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-sheet-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="refresh-receipts">Refresh</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="import-flow">Import flow</button>
            <input id="devspace-ai-flow-import" type="file" accept=".json,application/json" hidden />
          </div>
          <div class="devspace-ai-receipt-detail" id="devspace-ai-receipt-detail" hidden></div>
          <div class="devspace-ai-history" id="devspace-ai-receipts"></div>
          <div class="devspace-ai-history-empty" id="devspace-ai-receipts-empty">No receipts yet.</div>
          <div class="devspace-ai-receipts-heading">Flows</div>
          <div class="devspace-ai-history" id="devspace-ai-flows"></div>
          <div class="devspace-ai-history-empty" id="devspace-ai-flows-empty">No saved flows yet.</div>
          <div class="devspace-ai-receipt-detail" id="devspace-ai-flow-detail" hidden></div>
          <div class="devspace-ai-receipts-heading">Paused checkpoints</div>
          <div class="devspace-ai-history" id="devspace-ai-checkpoints"></div>
          <div class="devspace-ai-history-empty" id="devspace-ai-checkpoints-empty">No paused checkpoints.</div>
        </div>
      </section>
      <section class="devspace-ai-view devspace-ai-sheet" data-ai-view="audit" hidden>
        <div class="devspace-ai-sheet-scroll">
          <div class="devspace-ai-audit-toolbar">
            <span id="devspace-ai-audit-count">0 actions</span>
            <span class="devspace-ai-audit-toolbar-actions">
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="export-audit">Export</button>
              <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="clear-audit">Clear</button>
            </span>
          </div>
          <div class="devspace-ai-audit" id="devspace-ai-audit"></div>
          <div class="devspace-ai-audit-empty" id="devspace-ai-audit-empty">No audit records yet.</div>
        </div>
      </section>
    </div>
  </aside>
`;

function createElement(document, tag, options = {}) {
  const element = document.createElement(tag);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined) {
    element.textContent = options.text;
  }
  if (options.attributes) {
    for (const [name, value] of Object.entries(options.attributes)) {
      if (value !== null && value !== undefined && value !== false) {
        element.setAttribute(name, String(value));
      }
    }
  }
  if (options.dataset) {
    for (const [name, value] of Object.entries(options.dataset)) {
      element.dataset[name] = String(value);
    }
  }
  if (options.children) {
    for (const child of options.children) {
      if (child) {
        element.append(child);
      }
    }
  }
  return element;
}

function normalizeToolName(name) {
  return String(name ?? "")
    .replace(/^MCP Tool\s+/i, "")
    .replace(/^mcp__[^_]+__/, "")
    .trim();
}

function toolLabel(name) {
  const base = normalizeToolName(name);
  const labels = {
    browser_snapshot: "Read page",
    browser_page_info: "Page info",
    browser_screenshot: "Screenshot",
    browser_wait_for: "Wait",
    browser_act: "Run batch",
    browser_tabs: "Tabs",
    browser_click: "Click",
    browser_type: "Type",
    browser_select: "Select",
    browser_scroll: "Scroll",
    browser_hover: "Hover",
    browser_drag: "Drag",
    browser_key: "Key",
    browser_upload: "Upload",
    browser_download: "Download",
    browser_downloads: "Downloads",
    browser_navigate: "Navigate",
    browser_back: "Back",
    browser_forward: "Forward",
    browser_reload: "Reload",
    browser_tab_open: "Open tab",
    browser_tab_switch: "Switch tab",
    browser_tab_close: "Close tab",
    devspace_projects: "Projects",
    devspace_resources: "Resources",
    devspace_open_resource: "Open resource",
    devspace_save_snapshot: "Save snapshot",
    shell: "Shell command",
  };
  return labels[base] || base;
}

function capitalize(value) {
  const text = String(value || "");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

function statusLabel(value) {
  return capitalize(String(value || "").replace(/_/g, " "));
}

function decisionLabel(value) {
  const labels = {
    not_required: "Automatic",
    auto: "Auto",
    allowed: "Allowed",
    remembered_task: "Action memory",
    remembered_domain: "Site memory",
    site_policy: "Site allow",
    blocked_by_policy: "Blocked by site policy",
    pending: "Pending",
    denied: "Denied",
  };
  return labels[value] || capitalize(value || "auto");
}

function modeLabel(value) {
  const labels = {
    ask: "Ask before actions",
    auto: "Auto (site)",
    readonly: "Read-only",
  };
  return labels[value] || value;
}

function providerStatus(provider) {
  if (provider.disabled) {
    return "Disabled";
  }
  if (!provider.installed) {
    return "Not installed";
  }
  if (provider.browserTools === false) {
    return "Not enabled";
  }
  if (!provider.signedIn) {
    return "Sign in";
  }
  if (provider.error) {
    return "Not ready";
  }
  return "Ready";
}

function toolSummary(name, input) {
  if (!input) {
    return "";
  }
  const base = normalizeToolName(name);
  if (base === "browser_navigate" || base === "browser_tab_open") {
    return input.url || "";
  }
  if (base === "browser_act") {
    return Array.isArray(input.steps) ? `${input.steps.length} steps` : "";
  }
  if (
    base === "browser_click" ||
    base === "browser_type" ||
    base === "browser_select" ||
    base === "browser_hover"
  ) {
    if (input.ref) {
      return `ref ${input.ref}`;
    }
    if (input.x !== undefined && input.y !== undefined) {
      return `(${input.x}, ${input.y})`;
    }
    return "";
  }
  if (base === "browser_drag") {
    if (input.fromRef || input.toRef) {
      return `${input.fromRef || "?"} → ${input.toRef || "?"}`;
    }
    if (input.fromX !== undefined && input.toX !== undefined) {
      return `(${input.fromX}, ${input.fromY}) → (${input.toX}, ${input.toY})`;
    }
    return "";
  }
  if (base === "browser_tab_switch" || base === "browser_tab_close") {
    return input.tabId ? `tab ${input.tabId}` : "";
  }
  if (base === "devspace_open_resource") {
    return input.resourceId || "";
  }
  if (base === "shell") {
    return input.command || "";
  }
  return "";
}

function hostFromUrl(value) {
  try {
    return new URL(String(value)).host || String(value);
  } catch {
    return String(value || "");
  }
}

function normalizePlanStatus(status) {
  const value = String(status || "").toLowerCase();
  if (["completed", "complete", "done"].includes(value)) {
    return "done";
  }
  if (["in_progress", "running", "active"].includes(value)) {
    return "running";
  }
  if (["failed", "error"].includes(value)) {
    return "failed";
  }
  return "pending";
}

const SIMPLE_TRACE_LABELS = {
  browser_snapshot: "Read the page",
  browser_page_info: "Checked the page",
  browser_wait_for: "Waited for the page",
  browser_act: "Ran a browser workflow",
  browser_type: "Typed into a field",
  browser_tab_switch: "Switched tabs",
  browser_tab_close: "Closed a tab",
  browser_back: "Went back",
  browser_forward: "Went forward",
  browser_reload: "Reloaded the page",
  browser_downloads: "Checked downloads",
  devspace_open_resource: "Opened a saved resource",
  devspace_save_snapshot: "Saved a project snapshot",
  devspace_projects: "Listed projects",
  devspace_resources: "Listed project resources",
};

// eslint-disable-next-line complexity
function traceLabel(tool) {
  const name = normalizeToolName(tool.name);
  const input = tool.input || {};
  const simple = SIMPLE_TRACE_LABELS[name];
  if (simple) {
    return simple;
  }
  switch (name) {
    case "browser_navigate":
      return `Opened ${hostFromUrl(input.url)}`;
    case "browser_tab_open":
      return `Opened a tab at ${hostFromUrl(input.url)}`;
    case "browser_click":
      if (input.ref) {
        return `Clicked ${input.ref}`;
      }
      if (input.x !== undefined && input.y !== undefined) {
        return `Clicked (${input.x}, ${input.y})`;
      }
      return "Clicked an element";
    case "browser_select":
      return input.value
        ? `Selected ${input.value}`
        : "Changed a select control";
    case "browser_scroll":
      return input.direction === "up" ? "Scrolled up" : "Scrolled down";
    case "browser_hover":
      if (input.ref) {
        return `Hovered ${input.ref}`;
      }
      if (input.x !== undefined && input.y !== undefined) {
        return `Hovered (${input.x}, ${input.y})`;
      }
      return "Hovered an element";
    case "browser_drag":
      if (
        input.fromX !== undefined &&
        input.fromY !== undefined &&
        input.toX !== undefined &&
        input.toY !== undefined
      ) {
        return `Dragged (${input.fromX}, ${input.fromY}) to (${input.toX}, ${input.toY})`;
      }
      return `Dragged ${input.fromRef || "an element"} to ${
        input.toRef || "a target"
      }`;
    case "browser_key":
      return `Pressed ${input.key || "a key"}`;
    case "browser_screenshot":
      if (input.fullPage) {
        return "Captured the full page";
      }
      if (input.ref) {
        return `Captured ${input.ref}`;
      }
      return "Captured the viewport";
    case "browser_act":
      return `Ran ${Array.isArray(input.steps) ? input.steps.length : 0} batch step(s)`;
    case "browser_upload":
      return input.suggestedName
        ? `Chose ${input.suggestedName}`
        : "Chose a file to upload";
    case "browser_download":
      return `Downloaded ${input.fileName || hostFromUrl(input.url)}`;
    default:
      return toolLabel(name);
  }
}

function receiptEventText(event) {
  if (event.type === "tool") {
    return `${event.tool || "tool"} · ${event.ok ? "ok" : "failed"}${
      event.batch ? ` · ${event.batch.steps} steps` : ""
    }`;
  }
  if (event.type === "approval") {
    return `${event.tool || "action"} · ${event.decision || event.status || ""}`;
  }
  if (event.type === "handoff") {
    return `${event.status || "handoff"}${
      event.filled ? " · field filled" : ""
    }`;
  }
  return event.status || "";
}

export class DevSpaceAIPanel {
  #document;
  #root;
  #callbacks;
  #state = {
    status: "idle",
    statusText: "Ready",
    health: null,
    settings: null,
    harness: "stopped",
    context: null,
    messages: [],
    tools: [],
    approvals: [],
    handoff: null,
    taskId: null,
    busy: false,
    engine: "claude-code",
    settingsEngine: "",
    mode: "ask",
    error: null,
    sitePolicies: [],
    audit: [],
    plan: [],
    history: [],
    receipts: [],
    checkpoints: [],
    receiptDetail: null,
    flows: [],
    flowDetail: null,
    memoryResults: [],
    memoryQuery: "",
    model: "",
    taskStartedAt: null,
    taskFinishedAt: null,
    view: "chat",
    menuOpen: false,
    voiceMode: "agent",
    voice: null,
  };
  #autoScroll = true;
  #engineChosen = false;
  #traceCollapsed = new Set();
  #timer = null;
  #menuOutsideHandler = null;

  constructor(document, callbacks = {}) {
    this.#document = document;
    this.#callbacks = callbacks;
  }

  mount(container) {
    const parsed = new DOMParser().parseFromString(
      `<body>${PANEL_MARKUP}</body>`,
      "text/html"
    );
    this.#root = createElement(this.#document, "div", {
      className: "devspace-ai-root",
      attributes: { id: "devspace-ai-root", hidden: true },
    });
    for (const child of [...parsed.body.childNodes]) {
      this.#root.append(this.#document.importNode(child, true));
    }
    container.append(this.#root);
    this.#bind();
    this.#render();
    this.setView("chat");
  }

  get root() {
    return this.#root;
  }

  get handoff() {
    return this.#state.handoff;
  }

  get isOpen() {
    return !!this.#root && !this.#root.hidden;
  }

  open() {
    if (!this.#root) {
      return;
    }
    const wasOpen = !this.#root.hidden;
    this.#root.hidden = false;
    this.#callbacks.onOpen?.();
    if (this.#state.busy) {
      this.#ensureTimer();
    }
    if (wasOpen) {
      this.focusComposer();
    }
  }

  close() {
    if (!this.#root) {
      return;
    }
    this.#setMenuOpen(false);
    this.#stopTimer();
    this.#root.hidden = true;
    this.#callbacks.onClose?.();
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  destroy() {
    this.#stopTimer();
    this.#setMenuOpen(false);
    this.#root?.remove();
    this.#root = null;
  }

  focusComposer() {
    this.#root?.querySelector("#devspace-ai-input")?.focus();
  }

  setContext(context) {
    this.#state.context = context;
    this.#renderContext();
    this.#renderScope();
  }

  setHealth(health) {
    this.#state.health = health;
    this.#renderEngines();
    this.#renderSetup();
    this.#renderStatus();
    this.#renderContextList();
    this.#renderSettings();
  }

  setSettings(settings) {
    this.#state.settings = settings || null;
    if (!this.#state.settingsEngine) {
      this.#state.settingsEngine = settings?.engine || this.#state.engine;
    }
    this.#renderSettings();
  }

  setSettingsProvider(engine) {
    const value = String(engine || "");
    if (!value) {
      return;
    }
    this.#state.settingsEngine = value;
    this.#renderSettings();
  }

  setSitePolicies(policies) {
    this.#state.sitePolicies = Array.isArray(policies)
      ? policies
          .filter(
            policy =>
              policy &&
              typeof policy.origin === "string" &&
              policy.origin.trim()
          )
          .map(policy => ({
            origin: policy.origin.trim(),
            decision: policy.decision === "deny" ? "deny" : "allow",
            scope: policy.scope === "session" ? "session" : "persistent",
          }))
      : [];
    this.#renderAllowedDomains();
    this.#renderContextList();
  }

  setAllowedDomains(domains) {
    this.setSitePolicies(
      (Array.isArray(domains) ? domains : []).map(origin => ({
        origin,
        decision: "allow",
        scope: "persistent",
      }))
    );
  }

  get model() {
    return this.#root?.querySelector("#devspace-ai-model")?.value.trim() || "";
  }

  setModel(value) {
    this.#state.model = String(value || "");
    const input = this.#root?.querySelector("#devspace-ai-model");
    if (input && input.value !== this.#state.model) {
      input.value = this.#state.model;
    }
  }

  setHistory(entries) {
    this.#state.history = Array.isArray(entries) ? entries : [];
    this.#renderHistory();
  }

  setHandoff(handoff) {
    this.#state.handoff = handoff || null;
    this.#renderHandoff();
    this.#renderStatus();
  }

  clearHandoff() {
    this.#state.handoff = null;
    this.#renderHandoff();
    this.#renderStatus();
  }

  setReceipts(receipts) {
    this.#state.receipts = Array.isArray(receipts) ? receipts : [];
    this.#renderReceipts();
  }

  setCheckpoints(checkpoints) {
    this.#state.checkpoints = Array.isArray(checkpoints) ? checkpoints : [];
    this.#renderReceipts();
  }

  setReceiptDetail(receipt) {
    this.#state.receiptDetail = receipt || null;
    this.#renderReceiptDetail();
    this.#renderReceipts();
  }

  setFlows(flows) {
    this.#state.flows = Array.isArray(flows) ? flows : [];
    this.#renderFlows();
  }

  setMemoryResults(query, results) {
    this.#state.memoryQuery = String(query || "");
    this.#state.memoryResults = Array.isArray(results) ? results : [];
    this.#renderMemory();
  }

  setFlowDetail(flow) {
    this.#state.flowDetail = flow || null;
    this.#renderFlowDetail();
  }

  sendPrompt(prompt) {
    this.#sendPrompt(prompt);
  }

  setAudit(entries) {
    this.#state.audit = Array.isArray(entries) ? entries : [];
    this.#renderAudit();
  }

  setPlan(entries) {
    this.#state.plan = Array.isArray(entries) ? entries : [];
    this.#renderPlan();
    this.#renderTranscript();
  }

  setHarness(status) {
    this.#state.harness = status;
    const footer = this.#root?.querySelector("#devspace-ai-harness-status");
    if (footer) {
      if (status === "running") {
        footer.textContent = "Local harness running";
      } else if (status === "starting") {
        footer.textContent = "Starting local harness…";
      } else {
        footer.textContent = "Local harness stopped";
      }
    }
    this.#renderStatus();
  }

  setEngine(engine) {
    this.#state.engine = engine;
    this.#renderEngines();
  }

  setMode(mode) {
    this.#state.mode = mode;
    const select = this.#root?.querySelector("#devspace-ai-mode");
    if (select) {
      select.value = mode;
      select.title = modeLabel(mode);
    }
  }

  get voiceMode() {
    return this.#state.voiceMode;
  }

  setVoiceMode(mode) {
    this.#state.voiceMode = mode === "voice" ? "voice" : "agent";
    for (const button of this.#root?.querySelectorAll("[data-ai-mode]") || []) {
      const selected = button.dataset.aiMode === this.#state.voiceMode;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
    }
    this.#renderVoiceMode();
    this.#renderVoiceStatus();
    this.#renderComposer();
  }

  setVoiceState(snapshot) {
    this.#state.voice = snapshot || null;
    if (snapshot?.mode === "voice" || snapshot?.mode === "agent") {
      this.#state.voiceMode = snapshot.mode;
    }
    this.#renderVoiceMode();
    this.#renderVoiceStatus();
    this.#renderComposer();
  }

  #voiceSnapshot() {
    return (
      this.#state.voice || {
        mode: this.#state.voiceMode,
        state: this.#state.voiceMode === "voice" ? "idle" : "off",
        consent: false,
        route: "local",
      }
    );
  }

  #renderVoiceMode() {
    const modebar = this.#root?.querySelector("#devspace-ai-modebar");
    if (!modebar) {
      return;
    }
    const voiceMode = this.#state.voiceMode === "voice";
    for (const button of modebar.querySelectorAll("[data-ai-mode]")) {
      const selected = button.dataset.aiMode === this.#state.voiceMode;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
    }
    const route = modebar.querySelector("#devspace-ai-voice-route");
    const toggle = modebar.querySelector("#devspace-ai-voice-toggle");
    const toggleIcon = modebar.querySelector("#devspace-ai-voice-toggle-icon");
    const toggleLabel = modebar.querySelector(
      "#devspace-ai-voice-toggle-label"
    );
    const snapshot = this.#voiceSnapshot();
    if (route) {
      route.hidden = !voiceMode;
      route.textContent =
        snapshot.route === "realtime" ? "Cloud speech" : "Local speech";
    }
    if (toggle) {
      toggle.hidden = !voiceMode;
      const state = snapshot.state || "idle";
      const unavailable =
        !voiceMode ||
        [
          "requesting",
          "transcribing",
          "dispatching",
          "waiting",
          "handoff",
        ].includes(state);
      toggle.disabled = unavailable;
      toggle.classList.toggle("is-listening", state === "listening");
      const labels = {
        idle: "Listen",
        error: "Retry",
        listening: "Stop",
        working: "Talk",
        requesting: "Starting",
        transcribing: "Transcribing",
        dispatching: "Starting",
        waiting: "Needs you",
        handoff: "Needs you",
      };
      const label = labels[state] || "Listen";
      if (toggleLabel) {
        toggleLabel.textContent = label;
      }
      if (toggleIcon) {
        toggleIcon.setAttribute(
          "src",
          ["waiting", "handoff", "requesting"].includes(state)
            ? ICONS.micBlocked
            : ICONS.mic
        );
      }
      if (state === "listening") {
        toggle.title = "Stop listening and transcribe";
      } else if (state === "working") {
        toggle.title = "Start a new voice turn";
      } else if (state === "error") {
        toggle.title = "Retry voice listening";
      } else {
        toggle.title = "Start voice listening";
      }
      toggle.setAttribute("aria-label", toggle.title);
    }
  }

  #renderVoiceStatus() {
    const box = this.#root?.querySelector("#devspace-ai-voice-status");
    if (!box) {
      return;
    }
    const voiceMode = this.#state.voiceMode === "voice";
    box.hidden = !voiceMode;
    if (!voiceMode) {
      return;
    }
    const snapshot = this.#voiceSnapshot();
    const state = snapshot.state || "idle";
    const labels = {
      idle: "Voice ready",
      requesting: "Starting microphone…",
      listening: "Listening…",
      transcribing: "Transcribing…",
      dispatching: "Starting agent…",
      working: "Working…",
      waiting: "Approval needed",
      handoff: "Private step needed",
      error: snapshot.error || snapshot.statusText || "Voice needs attention",
      off: "Voice off",
    };
    const label = box.querySelector("#devspace-ai-voice-status-label");
    const partial = box.querySelector("#devspace-ai-voice-partial");
    if (label) {
      if (state === "error") {
        label.textContent =
          snapshot.error || snapshot.statusText || labels.error;
      } else if (snapshot.statusText && state !== "idle") {
        label.textContent = snapshot.statusText;
      } else {
        label.textContent = labels[state] || "Voice ready";
      }
    }
    if (partial) {
      const text = String(snapshot.partial || "").trim();
      partial.textContent = text;
      partial.hidden = !text;
    }
    box.dataset.voiceState = state;
    box.classList.toggle("is-listening", state === "listening");
    box.classList.toggle("is-working", state === "working");
    box.classList.toggle(
      "is-waiting",
      state === "waiting" || state === "handoff"
    );
    box.classList.toggle("is-error", state === "error");
  }

  setStatus(status, text) {
    if (status === "working" || status === "waiting") {
      if (!this.#state.taskStartedAt || this.#state.taskFinishedAt) {
        this.#state.taskStartedAt = Date.now();
        this.#state.taskFinishedAt = null;
      }
      this.#ensureTimer();
    } else if (status === "idle") {
      if (this.#state.taskStartedAt && !this.#state.taskFinishedAt) {
        this.#state.taskFinishedAt = Date.now();
      }
      this.#stopTimer();
    }
    this.#state.status = status;
    this.#state.statusText = text || status;
    this.#state.busy = status === "working" || status === "waiting";
    if (this.#state.messages.length) {
      this.#renderTranscript();
    }
    this.#renderStatus();
    this.#renderComposer();
    this.#renderTakeover();
  }

  #renderTakeover() {
    const row = this.#root?.querySelector("#devspace-ai-takeover");
    if (!row) {
      return;
    }
    const active =
      this.#state.busy ||
      this.#state.status === "working" ||
      this.#state.status === "waiting";
    row.hidden = !active;
    const text = row.querySelector(".devspace-ai-takeover-text");
    if (text) {
      text.textContent =
        this.#state.status === "waiting"
          ? "Agent is waiting for your approval"
          : "Agent is controlling this tab";
    }
  }

  addMessage(message) {
    this.#state.messages.push(message);
    this.#renderTranscript();
    this.#renderEmpty();
  }

  appendAssistantDelta(text) {
    const last = this.#state.messages.at(-1);
    if (last?.role === "assistant" && last.streaming) {
      last.text += text;
    } else {
      this.#state.messages.push({
        role: "assistant",
        text,
        streaming: true,
      });
    }
    this.#updateAssistantStream();
    this.#renderEmpty();
  }

  #updateAssistantStream() {
    const transcript = this.#root?.querySelector("#devspace-ai-transcript");
    const last = this.#state.messages.at(-1);
    if (!transcript || last?.role !== "assistant") {
      return;
    }
    let bubble = transcript.querySelector('[data-ai-streaming-message="true"]');
    if (!bubble) {
      transcript.querySelector(".devspace-ai-skeleton")?.remove();
      bubble = this.#messageBubble(last);
      if (!bubble) {
        return;
      }
      bubble.dataset.aiStreamingMessage = "true";
      transcript.append(bubble);
    } else {
      const text = bubble.querySelector(".devspace-ai-message-text");
      if (text) {
        text.replaceChildren();
        this.#renderRichText(text, last.text);
        text.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-stream-caret",
          })
        );
      }
    }
    if (this.#autoScroll) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }

  finishAssistantStream() {
    const last = this.#state.messages.at(-1);
    if (last?.role === "assistant") {
      last.streaming = false;
      this.#renderTranscript();
    }
  }

  addError(message, hint = null) {
    this.#state.messages.push({ role: "error", text: message, hint });
    this.#state.error = message;
    if (this.#state.taskStartedAt && !this.#state.taskFinishedAt) {
      this.#state.taskFinishedAt = Date.now();
    }
    this.#stopTimer();
    this.#renderTranscript();
    this.#renderEmpty();
    this.#renderStatus();
  }

  addDone(result) {
    this.#state.messages.push({
      role: "done",
      text: "Task complete",
      result,
    });
    if (this.#state.taskStartedAt && !this.#state.taskFinishedAt) {
      this.#state.taskFinishedAt = Date.now();
    }
    this.#stopTimer();
    this.#renderTranscript();
    this.#renderStatus();
  }

  get engine() {
    return this.#state.engine;
  }

  get settingsProvider() {
    return this.#state.settingsEngine;
  }

  addTool(tool) {
    const record = {
      ...tool,
      status: tool.status || "running",
      startedAt: Date.now(),
    };
    this.#state.tools.push(record);
    this.#state.messages.push({ role: "tool", tool: record });
    if (this.#state.busy) {
      this.#ensureTimer();
    }
    this.#renderActivity();
    this.#renderTranscript();
    this.#renderEmpty();
    this.#renderActivityCount();
  }

  updateTool(id, patch) {
    const tool = this.#state.tools.find(item => item.id === id);
    if (!tool) {
      return;
    }
    Object.assign(tool, patch, { finishedAt: Date.now() });
    this.#renderActivity();
    this.#renderTranscript();
    this.#renderActivityCount();
  }

  addApproval(approval) {
    this.#state.approvals.push(approval);
    this.#renderApproval();
    this.#renderTranscript();
    this.#renderActivityCount();
  }

  resolveApproval(id) {
    this.#state.approvals = this.#state.approvals.filter(
      item => item.id !== id
    );
    this.#renderApproval();
    this.#renderTranscript();
    this.#renderActivityCount();
  }

  clearTask() {
    this.#state.messages = [];
    this.#state.tools = [];
    this.#state.approvals = [];
    this.#state.plan = [];
    this.#state.taskId = null;
    this.#state.error = null;
    this.#state.busy = false;
    this.#state.status = "idle";
    this.#state.statusText = "Ready";
    this.#state.taskStartedAt = null;
    this.#state.taskFinishedAt = null;
    this.#traceCollapsed.clear();
    this.#stopTimer();
    this.#setMenuOpen(false);
    this.setView("chat");
    this.#renderTranscript();
    this.#renderPlan();
    this.#renderActivity();
    this.#renderApproval();
    this.#renderEmpty();
    this.#renderStatus();
    this.#renderComposer();
    this.#renderActivityCount();
    this.#renderTakeover();
  }

  setBusy(busy) {
    if (busy) {
      if (!this.#state.taskStartedAt || this.#state.taskFinishedAt) {
        this.#state.taskStartedAt = Date.now();
        this.#state.taskFinishedAt = null;
        this.#traceCollapsed.clear();
      }
      this.#ensureTimer();
    } else {
      if (this.#state.taskStartedAt && !this.#state.taskFinishedAt) {
        this.#state.taskFinishedAt = Date.now();
      }
      this.#stopTimer();
    }
    this.#state.busy = busy;
    if (this.#state.messages.length) {
      this.#renderTranscript();
    }
    this.#renderComposer();
    this.#renderStatus();
    this.#renderTakeover();
  }

  setView(view) {
    const target = [
      "chat",
      "activity",
      "context",
      "settings",
      "history",
      "receipts",
      "memory",
      "audit",
    ].includes(view)
      ? view
      : "chat";
    this.#state.view = target;
    for (const section of this.#root.querySelectorAll("[data-ai-view]")) {
      section.hidden = section.dataset.aiView !== target;
    }
    const sheetHeader = this.#root.querySelector("#devspace-ai-sheet-header");
    const sheetTitle = this.#root.querySelector("#devspace-ai-sheet-title");
    const contextStrip = this.#root.querySelector(".devspace-ai-context-strip");
    const modebar = this.#root.querySelector("#devspace-ai-modebar");
    if (sheetHeader) {
      sheetHeader.hidden = target === "chat";
    }
    if (sheetTitle) {
      sheetTitle.textContent = VIEW_TITLES[target] || "";
    }
    if (contextStrip) {
      contextStrip.hidden = target !== "chat";
    }
    if (modebar) {
      modebar.hidden = target !== "chat";
    }
    if (target === "settings") {
      this.#renderVoiceMode();
      this.#renderVoiceStatus();
    }
    this.#setMenuOpen(false);
    if (target === "activity") {
      this.#renderPlan();
      this.#renderActivity();
    } else if (target === "context") {
      this.#renderContextList();
      this.#renderAllowedDomains();
    } else if (target === "settings") {
      this.#renderSettings();
    } else if (target === "history") {
      this.#callbacks.onRefreshHistory?.();
      this.#renderHistory();
    } else if (target === "receipts") {
      this.#callbacks.onRefreshReceipts?.();
      this.#callbacks.onRefreshCheckpoints?.();
      this.#callbacks.onRefreshFlows?.();
      this.#renderReceipts();
    } else if (target === "memory") {
      this.#renderMemory();
    } else if (target === "audit") {
      this.#callbacks.onRefreshAudit?.();
      this.#renderAudit();
    }
  }

  #setMenuOpen(open) {
    const menu = this.#root?.querySelector("#devspace-ai-menu");
    const button = this.#root?.querySelector('[data-ai-action="toggle-menu"]');
    if (!menu || !button) {
      return;
    }
    this.#state.menuOpen = !!open;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(!!open));
    if (open) {
      if (this.#menuOutsideHandler) {
        return;
      }
      this.#menuOutsideHandler = event => {
        if (!menu.contains(event.target) && !button.contains(event.target)) {
          this.#setMenuOpen(false);
        }
      };
      this.#document.addEventListener(
        "pointerdown",
        this.#menuOutsideHandler,
        true
      );
    } else if (this.#menuOutsideHandler) {
      this.#document.removeEventListener(
        "pointerdown",
        this.#menuOutsideHandler,
        true
      );
      this.#menuOutsideHandler = null;
    }
  }

  #ensureTimer() {
    if (this.#timer) {
      return;
    }
    const view = this.#document.defaultView;
    if (!view) {
      return;
    }
    this.#timer = view.setInterval(() => this.#tickTimer(), 1000);
  }

  #stopTimer() {
    if (!this.#timer) {
      return;
    }
    this.#document.defaultView?.clearInterval(this.#timer);
    this.#timer = null;
  }

  #tickTimer() {
    this.#renderStatus();
    const active = this.#root?.querySelector(
      '.devspace-ai-trace[data-ai-trace-active="true"]'
    );
    if (!active) {
      return;
    }
    const title = active.querySelector(".devspace-ai-trace-title");
    if (!title) {
      return;
    }
    const startedAt = Number(active.dataset.aiTraceStart) || 0;
    if (this.#state.status === "waiting") {
      title.textContent = "Waiting for approval";
      return;
    }
    const elapsed = this.#formatElapsed(this.#elapsedSeconds(startedAt));
    title.textContent = elapsed ? `Working · ${elapsed}` : "Working";
  }

  #elapsedSeconds(startedAt = this.#state.taskStartedAt) {
    const start = Number(startedAt) || 0;
    if (!start) {
      return 0;
    }
    const end = this.#state.taskFinishedAt || Date.now();
    return Math.max(0, Math.round((end - start) / 1000));
  }

  #formatElapsed(seconds) {
    return seconds >= 1 ? `${seconds}s` : "";
  }

  #statusText() {
    if (this.#state.harness === "starting") {
      return "Starting harness";
    }
    if (this.#state.harness === "stopped") {
      return "Harness stopped";
    }
    if (this.#state.status === "working") {
      return "Working";
    }
    if (this.#state.handoff) {
      return this.#state.handoff.status === "taken"
        ? "You have control"
        : "Needs you";
    }
    if (this.#state.status === "waiting") {
      return "Approval needed";
    }
    if (this.#state.error) {
      return "Needs attention";
    }
    return this.#state.statusText || "Ready";
  }

  #bind() {
    // eslint-disable-next-line complexity
    this.#root.addEventListener("click", event => {
      const modeButton = event.target.closest("[data-ai-mode]");
      if (modeButton) {
        this.#callbacks.onVoiceModeChange?.(modeButton.dataset.aiMode);
        return;
      }
      const viewTarget = event.target.closest("[data-ai-view-target]");
      if (viewTarget) {
        this.setView(viewTarget.dataset.aiViewTarget);
        return;
      }
      const traceToggle = event.target.closest("[data-ai-trace-toggle]");
      if (traceToggle) {
        const id = traceToggle.dataset.aiTraceToggle;
        if (this.#traceCollapsed.has(id)) {
          this.#traceCollapsed.delete(id);
        } else {
          this.#traceCollapsed.add(id);
        }
        const wasAutoScroll = this.#autoScroll;
        this.#autoScroll = false;
        this.#renderTranscript();
        this.#autoScroll = wasAutoScroll;
        return;
      }
      const copy = event.target.closest("[data-ai-copy]");
      if (copy) {
        this.#callbacks.onCopyText?.(copy.dataset.aiCopy || "");
        return;
      }
      const action = event.target.closest("[data-ai-action]");
      if (action) {
        if (action.dataset.aiAction !== "toggle-menu") {
          this.#setMenuOpen(false);
        }
        this.#handleAction(action.dataset.aiAction, action);
        return;
      }
      const suggestion = event.target.closest("[data-ai-suggestion]");
      if (suggestion) {
        this.#sendPrompt(suggestion.dataset.aiSuggestion);
        return;
      }
      const removeDomain = event.target.closest("[data-ai-domain-remove]");
      if (removeDomain) {
        const origin = removeDomain.dataset.aiDomainRemove;
        if (this.#callbacks.onRemoveSitePolicy) {
          this.#callbacks.onRemoveSitePolicy(origin);
        } else {
          this.#callbacks.onRemoveDomain?.(origin);
        }
        return;
      }
      const removeEngine = event.target.closest("[data-ai-custom-remove]");
      if (removeEngine) {
        this.#callbacks.onRemoveCustomEngine?.(
          removeEngine.dataset.aiCustomRemove
        );
        return;
      }
      const resume = event.target.closest("[data-ai-resume]");
      if (resume) {
        this.#callbacks.onResumeTask?.(resume.dataset.aiResume);
        return;
      }
      const approval = event.target.closest("[data-ai-approval]");
      if (approval) {
        const current = this.#state.approvals[0];
        if (current) {
          this.#callbacks.onApproval?.(current.id, approval.dataset.aiApproval);
        }
        return;
      }
      const handoff = event.target.closest("[data-ai-handoff]");
      if (handoff) {
        this.#callbacks.onHandoffAction?.(handoff.dataset.aiHandoff);
        return;
      }
      const receipt = event.target.closest("[data-ai-receipt]");
      if (receipt) {
        this.#callbacks.onOpenReceipt?.(receipt.dataset.aiReceipt);
        return;
      }
      const checkpoint = event.target.closest("[data-ai-checkpoint-resume]");
      if (checkpoint) {
        this.#callbacks.onResumeCheckpoint?.(
          checkpoint.dataset.aiCheckpointResume
        );
        return;
      }
      const flowView = event.target.closest("[data-ai-flow-view]");
      if (flowView) {
        this.#callbacks.onOpenFlow?.(flowView.dataset.aiFlowView);
        return;
      }
      const flowRun = event.target.closest("[data-ai-flow-run]");
      if (flowRun) {
        this.#callbacks.onRunFlow?.(flowRun.dataset.aiFlowRun);
        return;
      }
      const flowExport = event.target.closest("[data-ai-flow-export]");
      if (flowExport) {
        this.#callbacks.onExportFlow?.(flowExport.dataset.aiFlowExport);
        return;
      }
      const flowDelete = event.target.closest("[data-ai-flow-delete]");
      if (flowDelete) {
        this.#callbacks.onDeleteFlow?.(flowDelete.dataset.aiFlowDelete);
        return;
      }
      const flowSave = event.target.closest("[data-ai-flow-save]");
      if (flowSave) {
        this.#callbacks.onSaveFlow?.(
          flowSave.dataset.aiFlowSave,
          this.#root.querySelector("#devspace-ai-flow-json")?.value || ""
        );
        return;
      }
      const flowFromReceipt = event.target.closest(
        "[data-ai-flow-from-receipt]"
      );
      if (flowFromReceipt) {
        this.#callbacks.onCreateFlowFromReceipt?.(
          flowFromReceipt.dataset.aiFlowFromReceipt,
          flowFromReceipt.dataset.aiFlowBatch
        );
        return;
      }
      const flowClose = event.target.closest("[data-ai-flow-close]");
      if (flowClose) {
        this.setFlowDetail(null);
      }
    });
    this.#root.addEventListener("keydown", event => {
      if (event.key !== "Escape") {
        return;
      }
      if (this.#state.menuOpen) {
        this.#setMenuOpen(false);
        event.stopPropagation();
        return;
      }
      if (this.#state.view !== "chat") {
        this.setView("chat");
        event.stopPropagation();
      }
    });
    this.#root
      .querySelector("#devspace-ai-input")
      ?.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          this.#sendFromComposer();
        }
      });
    this.#root
      .querySelector("#devspace-ai-input")
      ?.addEventListener("input", event => {
        const input = event.currentTarget;
        input.style.height = "auto";
        input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
        const send = this.#root.querySelector('[data-ai-action="send"]');
        if (send) {
          send.disabled = this.#state.busy || !input.value.trim();
        }
      });
    this.#root
      .querySelector("#devspace-ai-flow-import")
      ?.addEventListener("change", async event => {
        const file = event.currentTarget.files?.[0];
        if (!file) {
          return;
        }
        try {
          const text = await file.text();
          this.#callbacks.onImportFlow?.(text);
        } catch (error) {
          this.addError?.(error.message || String(error));
        } finally {
          event.currentTarget.value = "";
        }
      });
    this.#root
      .querySelector("#devspace-ai-engine-select")
      ?.addEventListener("change", event => {
        this.#engineChosen = true;
        this.#callbacks.onEngineChange?.(event.currentTarget.value);
      });
    this.#root
      .querySelector("#devspace-ai-mode")
      ?.addEventListener("change", event => {
        event.currentTarget.title = modeLabel(event.currentTarget.value);
        this.#callbacks.onModeChange?.(event.currentTarget.value);
      });
    this.#root
      .querySelector("#devspace-ai-model")
      ?.addEventListener("change", event => {
        event.currentTarget.title = event.currentTarget.value;
        this.#callbacks.onModelChange?.(event.currentTarget.value.trim());
      });
    this.#root
      .querySelector("#devspace-ai-settings-engine")
      ?.addEventListener("change", event => {
        this.#state.settingsEngine = event.currentTarget.value;
        this.#renderSettings();
      });
    this.#root
      .querySelector("#devspace-ai-settings-model")
      ?.addEventListener("change", event => {
        this.#callbacks.onSaveModel?.(
          event.currentTarget.value.trim(),
          this.#state.settingsEngine
        );
      });
    this.#root
      .querySelector("#devspace-ai-settings-reasoning")
      ?.addEventListener("change", event => {
        this.#callbacks.onSaveReasoning?.(
          event.currentTarget.value,
          this.#state.settingsEngine
        );
      });
    this.#root
      .querySelector("#devspace-ai-provider-disabled")
      ?.addEventListener("change", event => {
        this.#callbacks.onToggleProviderDisabled?.(
          event.currentTarget.checked,
          this.#state.settingsEngine
        );
      });
    this.#root
      .querySelector("#devspace-ai-transcript")
      ?.addEventListener("scroll", event => {
        const element = event.currentTarget;
        this.#autoScroll =
          element.scrollHeight - element.scrollTop - element.clientHeight < 40;
      });
  }

  // eslint-disable-next-line complexity
  #handleAction(action, element = null) {
    switch (action) {
      case "close":
        this.#callbacks.onRequestClose?.();
        break;
      case "new-task":
        this.clearTask();
        this.#callbacks.onNewTask?.();
        this.focusComposer();
        break;
      case "toggle-menu":
        this.#setMenuOpen(!this.#state.menuOpen);
        break;
      case "back-to-chat":
        this.setView("chat");
        this.focusComposer();
        break;
      case "refresh-context":
        this.#callbacks.onRefreshContext?.();
        break;
      case "refresh-engines":
        this.#callbacks.onRefreshEngines?.();
        break;
      case "send":
        this.#sendFromComposer();
        break;
      case "stop":
        this.#callbacks.onStop?.();
        break;
      case "open-settings":
        this.setView("settings");
        break;
      case "open-data-folder":
        this.#callbacks.onOpenDataFolder?.();
        break;
      case "add-domain":
        this.#addSitePolicyFromForm();
        break;
      case "save-provider-path": {
        const input = this.#root?.querySelector("#devspace-ai-provider-path");
        this.#callbacks.onSaveProviderPath?.(
          input?.value.trim() || "",
          this.#state.settingsEngine
        );
        break;
      }
      case "clear-provider-path": {
        const input = this.#root?.querySelector("#devspace-ai-provider-path");
        if (input) {
          input.value = "";
        }
        this.#callbacks.onClearProviderPath?.(this.#state.settingsEngine);
        break;
      }
      case "use-provider":
        this.#callbacks.onEngineChange?.(this.#state.settingsEngine);
        break;
      case "open-setup-docs":
        this.#callbacks.onOpenSetupDocs?.(element?.dataset.aiUrl || "");
        break;
      case "save-voice-settings": {
        const patch = {
          inputMode:
            this.#root?.querySelector("#devspace-ai-voice-inputmode")?.value ||
            "push-to-talk",
          language:
            this.#root
              ?.querySelector("#devspace-ai-voice-language")
              ?.value.trim() || "auto",
          localEndpoint:
            this.#root
              ?.querySelector("#devspace-ai-voice-endpoint")
              ?.value.trim() || "",
          consent: !!this.#root?.querySelector("#devspace-ai-voice-consent")
            ?.checked,
        };
        this.#callbacks.onSaveVoiceSettings?.(patch);
        break;
      }
      case "voice-toggle":
        this.#callbacks.onVoiceToggle?.();
        break;
      case "save-limits":
        this.#callbacks.onSaveLimits?.(this.#collectLimits());
        break;
      case "reset-limits":
        this.#callbacks.onResetLimits?.();
        break;
      case "add-custom-engine": {
        const label =
          this.#root?.querySelector("#devspace-ai-custom-label")?.value || "";
        const command =
          this.#root?.querySelector("#devspace-ai-custom-command")?.value || "";
        if (!label.trim() || !command.trim()) {
          this.addError?.(
            "Enter a name and command for the custom engine.",
            "Example: My Agent / my-agent acp"
          );
          break;
        }
        this.#callbacks.onAddCustomEngine?.({
          label: label.trim(),
          command: command.trim(),
        });
        const labelInput = this.#root?.querySelector(
          "#devspace-ai-custom-label"
        );
        const commandInput = this.#root?.querySelector(
          "#devspace-ai-custom-command"
        );
        if (labelInput) {
          labelInput.value = "";
        }
        if (commandInput) {
          commandInput.value = "";
        }
        break;
      }
      case "take-over":
        this.#callbacks.onTakeOver?.();
        break;
      case "export-audit":
        this.#callbacks.onExportAudit?.();
        break;
      case "clear-audit":
        this.#callbacks.onClearAudit?.();
        break;
      case "clear-history":
        this.#callbacks.onClearHistory?.();
        break;
      case "refresh-receipts":
        this.#callbacks.onRefreshReceipts?.();
        this.#callbacks.onRefreshCheckpoints?.();
        this.#callbacks.onRefreshFlows?.();
        break;
      case "search-memory": {
        const query =
          this.#root?.querySelector("#devspace-ai-memory-query")?.value || "";
        this.#callbacks.onSearchMemory?.(query);
        break;
      }
      case "export-memory":
        this.#callbacks.onExportMemory?.();
        break;
      case "delete-memory":
        this.#callbacks.onDeleteMemory?.();
        break;
      case "import-flow":
        this.#root?.querySelector("#devspace-ai-flow-import")?.click();
        break;
      case "close-receipt":
        this.setReceiptDetail(null);
        break;
      case "clear-task":
        this.clearTask();
        this.#callbacks.onNewTask?.();
        break;
      default:
        break;
    }
  }

  #addSitePolicyFromForm() {
    const input = this.#root?.querySelector("#devspace-ai-domain-input");
    const value = input?.value.trim();
    if (!value) {
      return;
    }
    const decision =
      this.#root?.querySelector("#devspace-ai-policy-decision")?.value ||
      "allow";
    const scope =
      this.#root?.querySelector("#devspace-ai-policy-scope")?.value ||
      "persistent";
    if (this.#callbacks.onAddSitePolicy) {
      this.#callbacks.onAddSitePolicy(value, decision, scope);
    } else {
      this.#callbacks.onAddDomain?.(value);
    }
    input.value = "";
  }

  #sitePolicySummary() {
    const count = this.#state.sitePolicies.length;
    return count ? `${count} configured` : "None";
  }

  #sendFromComposer() {
    const input = this.#root.querySelector("#devspace-ai-input");
    const prompt = input?.value.trim();
    if (!prompt || this.#state.busy) {
      return;
    }
    input.value = "";
    input.style.height = "auto";
    this.#sendPrompt(prompt);
  }

  #sendPrompt(prompt) {
    if (this.#state.busy) {
      return;
    }
    this.#state.plan = [];
    this.#state.error = null;
    this.addMessage({ role: "user", text: prompt });
    this.setView("chat");
    this.#callbacks.onSend?.(prompt);
  }

  #render() {
    this.#renderEngines();
    this.#renderStatus();
    this.#renderContext();
    this.#renderTranscript();
    this.#renderEmpty();
    this.#renderComposer();
    this.#renderTakeover();
    this.#renderApproval();
    this.#renderActivity();
    this.#renderContextList();
    this.#renderActivityCount();
    this.#renderSetup();
    this.#renderPlan();
    this.#renderAudit();
    this.#renderAllowedDomains();
    this.#renderHistory();
    this.#renderHandoff();
    this.#renderReceipts();
    this.#renderFlows();
    this.#renderReceiptDetail();
    this.#renderFlowDetail();
    this.#renderMemory();
    this.#renderSettings();
    this.#renderVoiceMode();
    this.#renderVoiceStatus();
  }

  #renderEngines() {
    const select = this.#root?.querySelector("#devspace-ai-engine-select");
    if (!select) {
      return;
    }
    if (!this.#state.health) {
      select.replaceChildren(
        createElement(this.#document, "option", {
          text: this.#state.harness === "starting" ? "Starting…" : "Checking…",
          attributes: { value: "" },
        })
      );
      select.disabled = true;
      const loadingLabel = this.#root.querySelector(
        "#devspace-ai-engine-label"
      );
      if (loadingLabel) {
        loadingLabel.textContent = "Checking engine…";
      }
      return;
    }
    const health = this.#state.health;
    const list =
      Array.isArray(health.providers) && health.providers.length
        ? health.providers
        : [
            health.engines?.claude,
            health.engines?.codex,
            health.engines?.local,
          ].filter(Boolean);
    select.replaceChildren();
    if (!list.length) {
      select.append(
        createElement(this.#document, "option", {
          text: "No engines found",
          attributes: { value: "" },
        })
      );
      select.disabled = true;
      return;
    }
    select.disabled = false;
    const isReady = engine =>
      engine.installed &&
      engine.signedIn &&
      engine.browserTools !== false &&
      !engine.error;
    for (const engine of list) {
      const option = createElement(this.#document, "option", {
        text: engine.label,
        attributes: { value: engine.id },
      });
      if (!isReady(engine)) {
        option.disabled = true;
        let suffix = "not ready";
        if (!engine.installed) {
          suffix = "not installed";
        } else if (engine.browserTools === false) {
          suffix = "not enabled";
        } else if (!engine.signedIn) {
          suffix = "sign in";
        }
        option.textContent = `${engine.label} — ${suffix}`;
      }
      select.append(option);
    }
    const selected = list.find(
      engine => engine.id === this.#state.engine && isReady(engine)
    );
    const fallback = list.find(isReady);
    const keepSelected =
      this.#engineChosen &&
      list.some(engine => engine.id === this.#state.engine);
    const value =
      selected?.id || (keepSelected ? this.#state.engine : fallback?.id) || "";
    if (value) {
      select.value = value;
      this.#state.engine = value;
    }
    const label = this.#root.querySelector("#devspace-ai-engine-label");
    if (label) {
      const engine = list.find(item => item.id === this.#state.engine);
      label.textContent = engine?.version
        ? `${engine.label} · ${engine.version}`
        : engine?.label || "No engine";
    }
    const providerDot = this.#root.querySelector("#devspace-ai-provider-dot");
    if (providerDot) {
      const engine = list.find(item => item.id === this.#state.engine);
      providerDot.className = "devspace-ai-provider-dot";
      providerDot.classList.toggle("is-ready", !!engine && isReady(engine));
    }
    this.#renderModelOptions(list);
    select.disabled = this.#state.busy;
  }

  #renderModelOptions(list) {
    const datalist = this.#root?.querySelector("#devspace-ai-model-options");
    const input = this.#root?.querySelector("#devspace-ai-model");
    if (!datalist || !input) {
      return;
    }
    const provider = list.find(item => item.id === this.#state.engine);
    const suggestions = provider?.models?.length
      ? provider.models
      : MODEL_SUGGESTIONS[this.#state.engine] || [];
    datalist.replaceChildren();
    for (const model of suggestions) {
      datalist.append(
        createElement(this.#document, "option", {
          attributes: { value: model },
        })
      );
    }
    input.placeholder = suggestions.length ? "Auto" : "Model";
    if (!input.value && this.#state.model) {
      input.value = this.#state.model;
    }
  }

  #renderStatus() {
    const dot = this.#root?.querySelector("#devspace-ai-dot");
    const text = this.#root?.querySelector("#devspace-ai-status");
    const pill = this.#root?.querySelector("#devspace-ai-status-pill");
    if (!dot || !text) {
      return;
    }
    dot.className = "devspace-ai-dot";
    if (this.#state.status === "working") {
      dot.classList.add("is-working");
    } else if (this.#state.status === "waiting") {
      dot.classList.add("is-waiting");
    } else if (this.#state.error) {
      dot.classList.add("is-error");
    } else if (this.#state.harness === "running") {
      dot.classList.add("is-ready");
    } else if (this.#state.harness === "stopped") {
      dot.classList.add("is-stopped");
    }
    text.textContent = this.#statusText();
    if (pill) {
      pill.classList.toggle(
        "is-active",
        this.#state.status === "working" || this.#state.status === "waiting"
      );
      pill.classList.toggle("is-error", !!this.#state.error);
    }
  }

  #renderContext() {
    const context = this.#state.context;
    const project = this.#root?.querySelector("#devspace-ai-project");
    const tab = this.#root?.querySelector("#devspace-ai-tab");
    if (project) {
      project.textContent = context?.projectName || "No project";
    }
    if (tab) {
      const title = context?.tabTitle || "No active tab";
      const host = context?.tabHost ? ` · ${context.tabHost}` : "";
      tab.textContent = `${title}${host}`;
    }
  }

  #renderScope() {
    const scope = this.#root?.querySelector("#devspace-ai-scope");
    if (scope) {
      scope.textContent = this.#state.context?.tabId ? "Current tab" : "No tab";
    }
  }

  #renderTranscript() {
    const transcript = this.#root?.querySelector("#devspace-ai-transcript");
    if (!transcript) {
      return;
    }
    transcript.replaceChildren();
    const turns = this.#buildTurns();
    for (const [index, turn] of turns.entries()) {
      if (turn.user) {
        transcript.append(this.#messageBubble(turn.user));
      }
      const isLast = index === turns.length - 1;
      if (
        turn.tools.length ||
        (isLast && (this.#state.busy || this.#state.plan.length))
      ) {
        const trace = this.#trace(turn, index, isLast);
        if (trace) {
          transcript.append(trace);
        }
      }
      for (const response of turn.responses) {
        const bubble = this.#messageBubble(response);
        if (bubble) {
          transcript.append(bubble);
        }
      }
      for (const error of turn.errors) {
        transcript.append(this.#messageBubble(error));
      }
    }
    if (this.#state.busy && !this.#hasResponse(turns)) {
      transcript.append(this.#skeleton());
    }
    if (this.#autoScroll) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }

  #buildTurns() {
    const turns = [];
    let current = null;
    for (const message of this.#state.messages) {
      if (!current || message.role === "user") {
        current = { user: null, tools: [], responses: [], errors: [] };
        turns.push(current);
      }
      if (message.role === "user") {
        current.user = message;
      } else if (message.role === "tool") {
        current.tools.push(message.tool);
      } else if (message.role === "assistant") {
        current.responses.push(message);
      } else if (message.role === "error") {
        current.errors.push(message);
      }
    }
    return turns;
  }

  #hasResponse(turns) {
    const last = turns.at(-1);
    return !!last?.responses.some(message => String(message.text || "").trim());
  }

  #messageBubble(message) {
    if (message.role === "assistant" && !String(message.text || "").trim()) {
      return null;
    }
    const bubble = createElement(this.#document, "div", {
      className: `devspace-ai-message devspace-ai-message-${message.role}`,
    });
    const text = createElement(this.#document, "div", {
      className: "devspace-ai-message-text",
    });
    if (message.role === "assistant") {
      this.#renderRichText(text, message.text);
      if (message.streaming) {
        text.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-stream-caret",
          })
        );
      }
    } else {
      text.textContent = message.text || "";
    }
    bubble.append(text);
    if (message.role === "assistant" && message.streaming) {
      bubble.dataset.aiStreamingMessage = "true";
    }
    if (message.hint) {
      bubble.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-message-hint",
          text: message.hint,
        })
      );
    }
    return bubble;
  }

  #skeleton() {
    const skeleton = createElement(this.#document, "div", {
      className: "devspace-ai-skeleton",
      attributes: { "aria-hidden": "true" },
    });
    for (const width of ["82%", "64%", "46%"]) {
      skeleton.append(
        createElement(this.#document, "span", {
          attributes: { style: `width: ${width}` },
        })
      );
    }
    return skeleton;
  }

  #trace(turn, index, isLast) {
    const active = this.#state.busy && isLast;
    const plan = isLast ? this.#state.plan : [];
    const traceId = turn.tools[0]?.id || `turn-${index}`;
    const collapsed = this.#traceCollapsed.has(traceId);
    const startedAt =
      (isLast && this.#state.taskStartedAt) || turn.tools[0]?.startedAt || 0;
    const finishedAt = active
      ? 0
      : (isLast ? this.#state.taskFinishedAt : 0) ||
        turn.tools.at(-1)?.finishedAt ||
        0;
    const runningTool = [...turn.tools]
      .reverse()
      .find(tool => tool.status === "running");
    const runningPlanIndex = active
      ? plan.findLastIndex(
          entry =>
            normalizePlanStatus(entry.status || entry.state) === "running"
        )
      : -1;
    let activeKey = runningTool?.id || "";
    if (!activeKey && runningPlanIndex >= 0) {
      activeKey = `plan-${runningPlanIndex}`;
    }
    if (!activeKey && active) {
      activeKey = "compose";
    }
    const trace = createElement(this.#document, "div", {
      className: `devspace-ai-trace${collapsed ? " is-collapsed" : ""}${
        active ? " is-active" : ""
      }`,
      attributes: active
        ? {
            "data-ai-trace-active": "true",
            "data-ai-trace-start": String(startedAt || ""),
          }
        : {},
    });
    const toggle = createElement(this.#document, "button", {
      className: "devspace-ai-trace-toggle",
      attributes: {
        type: "button",
        "data-ai-trace-toggle": traceId,
        "aria-expanded": String(!collapsed),
        "aria-controls": `devspace-ai-trace-${traceId}`,
      },
      children: [
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-title",
          text: this.#traceTitle(active, startedAt, finishedAt, isLast),
        }),
        createElement(this.#document, "img", {
          className: "devspace-ai-trace-chevron",
          attributes: { src: ICONS.chevron, alt: "" },
        }),
      ],
    });
    const steps = createElement(this.#document, "div", {
      className: "devspace-ai-trace-steps",
      attributes: { id: `devspace-ai-trace-${traceId}` },
    });
    steps.hidden = collapsed;
    for (const [planIndex, entry] of plan.entries()) {
      steps.append(this.#tracePlanStep(entry, planIndex, activeKey));
    }
    for (const tool of turn.tools) {
      steps.append(this.#traceToolStep(tool, activeKey));
    }
    if (active && !runningTool && runningPlanIndex < 0) {
      const waiting = this.#state.status === "waiting";
      steps.append(
        this.#traceStep({
          label: waiting ? "Waiting for approval" : "Writing the answer",
          meta: waiting ? "Approval" : "Response",
          status: "running",
        })
      );
    }
    if (!steps.children.length) {
      return null;
    }
    trace.append(toggle, steps);
    return trace;
  }

  #traceTitle(active, startedAt, finishedAt, isLast) {
    const seconds = startedAt
      ? Math.max(
          0,
          Math.round(
            ((active ? Date.now() : finishedAt || startedAt) - startedAt) / 1000
          )
        )
      : 0;
    const elapsed = this.#formatElapsed(seconds);
    if (active) {
      if (this.#state.status === "waiting") {
        return "Waiting for approval";
      }
      return elapsed ? `Working · ${elapsed}` : "Working";
    }
    if (isLast && (this.#state.error || /stop/i.test(this.#state.statusText))) {
      return elapsed ? `Stopped after ${elapsed}` : "Stopped";
    }
    return elapsed ? `Worked for ${elapsed}` : "Worked";
  }

  #tracePlanStep(entry, index, activeKey) {
    const key = `plan-${index}`;
    const item = entry || {};
    const status = normalizePlanStatus(
      typeof item === "string" ? "" : item.status || item.state
    );
    const isActive = activeKey === key;
    let display = status;
    if (isActive) {
      display = "running";
    } else if (status === "running") {
      display = "pending";
    }
    const label =
      typeof item === "string"
        ? item
        : item.content || item.title || item.text || item.step || "Plan step";
    return this.#traceStep({
      label,
      meta: "Plan",
      status: display,
    });
  }

  #traceToolStep(tool, activeKey) {
    const isActive = activeKey === tool.id;
    let status = tool.status || "running";
    if (status === "running" && !isActive) {
      status = "pending";
    }
    let error = "";
    if (status === "failed") {
      error = tool.summary || "";
    } else if (status === "denied") {
      error = "Denied by you";
    }
    return this.#traceStep({
      label: traceLabel(tool),
      status,
      duration: this.#toolDuration(tool),
      error,
    });
  }

  #traceStep({
    label,
    meta = "",
    status = "pending",
    duration = "",
    error = "",
  }) {
    const row = createElement(this.#document, "div", {
      className: `devspace-ai-trace-step is-${status}`,
    });
    const icon = createElement(this.#document, "span", {
      className: "devspace-ai-trace-status",
    });
    if (status === "running") {
      icon.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-spinner",
        })
      );
    } else if (status === "done") {
      icon.append(
        createElement(this.#document, "img", {
          className: "devspace-ai-trace-icon",
          attributes: { src: ICONS.check, alt: "" },
        })
      );
    } else if (status === "failed" || status === "denied") {
      icon.append(
        createElement(this.#document, "img", {
          className: "devspace-ai-trace-icon",
          attributes: { src: ICONS.close, alt: "" },
        })
      );
    } else {
      icon.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-dot",
        })
      );
    }
    const copy = createElement(this.#document, "div", {
      className: "devspace-ai-trace-copy",
    });
    copy.append(
      createElement(this.#document, "span", {
        className: "devspace-ai-trace-label",
        text: label,
      })
    );
    if (meta) {
      copy.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-meta",
          text: meta,
        })
      );
    }
    if (error) {
      copy.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-error",
          text: error,
        })
      );
    }
    row.append(icon, copy);
    if (duration) {
      row.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-trace-duration",
          text: duration,
        })
      );
    }
    return row;
  }

  #toolDuration(tool) {
    if (!tool.startedAt || !tool.finishedAt) {
      return "";
    }
    const duration = Math.max(0, tool.finishedAt - tool.startedAt);
    if (duration < 1000) {
      return `${duration}ms`;
    }
    return `${(duration / 1000).toFixed(1)}s`;
  }

  #renderRichText(container, text) {
    const value = String(text ?? "");
    const pattern = /```([\s\S]*?)```|`([^`\n]+)`|\*\*([^*]+)\*\*/g;
    let last = 0;
    let match;
    while ((match = pattern.exec(value))) {
      if (match.index > last) {
        container.append(
          this.#document.createTextNode(value.slice(last, match.index))
        );
      }
      if (match[1] !== undefined) {
        const pre = createElement(this.#document, "pre", {
          className: "devspace-ai-code-block",
        });
        const code = createElement(this.#document, "code");
        code.textContent = match[1].replace(/^\n/, "");
        pre.append(code);
        container.append(pre);
      } else if (match[2] !== undefined) {
        const code = createElement(this.#document, "code", {
          className: "devspace-ai-inline-code",
          text: match[2],
        });
        container.append(code);
      } else if (match[3] !== undefined) {
        const strong = createElement(this.#document, "strong", {
          text: match[3],
        });
        container.append(strong);
      }
      last = pattern.lastIndex;
    }
    if (last < value.length) {
      container.append(this.#document.createTextNode(value.slice(last)));
    }
  }

  #renderEmpty() {
    const empty = this.#root?.querySelector("#devspace-ai-empty");
    if (!empty) {
      return;
    }
    const showEmpty = !this.#state.messages.length && !this.#state.busy;
    empty.hidden = !showEmpty;
    const transcript = this.#root?.querySelector("#devspace-ai-transcript");
    if (transcript) {
      transcript.hidden = showEmpty;
    }
    this.#renderSetup();
  }

  #renderSetup() {
    const setup = this.#root?.querySelector("#devspace-ai-setup");
    const text = this.#root?.querySelector("#devspace-ai-setup-text");
    if (!setup || !text) {
      return;
    }
    const health = this.#state.health;
    if (!health) {
      setup.hidden = true;
      return;
    }
    const providers =
      Array.isArray(health.providers) && health.providers.length
        ? health.providers
        : Object.values(health.engines ?? {}).filter(Boolean);
    const ready = providers.some(
      engine =>
        engine.installed &&
        engine.signedIn &&
        engine.browserTools !== false &&
        !engine.error
    );
    setup.hidden = ready;
    if (ready) {
      return;
    }
    const notSignedIn = providers.find(
      engine => engine.installed && !engine.signedIn && engine.hint
    );
    const notEnabled = providers.find(
      engine => engine.installed && engine.browserTools === false
    );
    const missing = providers.find(engine => !engine.installed && engine.hint);
    if (notSignedIn) {
      text.textContent = `${notSignedIn.label}: ${notSignedIn.hint}`;
    } else if (notEnabled) {
      text.textContent = `${notEnabled.label}: ${
        notEnabled.hint || notEnabled.error
      }`;
    } else if (missing) {
      text.textContent = `${missing.label}: ${missing.hint}`;
    } else {
      text.textContent =
        "Install Claude Code, OpenAI Codex, Google Antigravity, Gemini CLI, or Ollama, sign in outside DEVSPACE, then check again. No DEVSPACE account is required.";
    }
  }

  #settingsProviderList() {
    const health = this.#state.health;
    if (Array.isArray(health?.providers) && health.providers.length) {
      return health.providers;
    }
    return Object.values(health?.engines ?? {}).filter(Boolean);
  }

  #collectLimits() {
    const limits = {};
    for (const input of this.#root?.querySelectorAll("[data-limit-key]") ||
      []) {
      limits[input.dataset.limitKey] = Number(input.value);
    }
    return limits;
  }

  // eslint-disable-next-line complexity
  #renderSettings() {
    const select = this.#root?.querySelector("#devspace-ai-settings-engine");
    if (!select) {
      return;
    }
    const settings = this.#state.settings || {};
    const providers = this.#settingsProviderList();
    const disabled = new Set(settings.providers?.disabled || []);
    select.replaceChildren();
    if (!providers.length) {
      select.append(
        createElement(this.#document, "option", {
          text:
            this.#state.harness === "running" ? "No providers" : "Checking…",
          attributes: { value: "" },
        })
      );
    } else {
      for (const provider of providers) {
        const status = providerStatus(provider);
        const option = createElement(this.#document, "option", {
          text: `${provider.label} — ${status}`,
          attributes: { value: provider.id },
        });
        option.disabled = false;
        select.append(option);
      }
    }
    const engine =
      this.#state.settingsEngine || settings.engine || this.#state.engine || "";
    if (engine && !providers.some(provider => provider.id === engine)) {
      select.append(
        createElement(this.#document, "option", {
          text: `${engine} — not detected`,
          attributes: { value: engine },
        })
      );
    }
    if (engine) {
      select.value = engine;
    }
    const provider = providers.find(item => item.id === engine) || null;
    const detail = this.#root.querySelector("#devspace-ai-provider-detail");
    if (detail) {
      this.#renderProviderDetail(detail, provider, settings);
    }
    const pathInput = this.#root.querySelector("#devspace-ai-provider-path");
    if (pathInput && this.#document.activeElement !== pathInput) {
      pathInput.value = settings.providers?.paths?.[engine] || "";
    }
    if (pathInput) {
      pathInput.placeholder =
        provider?.id === "local"
          ? "http://127.0.0.1:11434"
          : provider?.path || "Auto-detect";
    }
    const disabledInput = this.#root.querySelector(
      "#devspace-ai-provider-disabled"
    );
    if (disabledInput) {
      disabledInput.checked = disabled.has(engine);
      disabledInput.disabled = !provider;
    }
    const note = this.#root.querySelector("#devspace-ai-provider-note");
    if (note) {
      note.textContent = provider
        ? "Selecting a provider here configures it. Use “Use for new tasks” to make it active. A custom path overrides auto-detection; clear it with Auto to search PATH again."
        : "Start the local harness to detect providers.";
    }
    const modelInput = this.#root.querySelector("#devspace-ai-settings-model");
    if (modelInput && this.#document.activeElement !== modelInput) {
      modelInput.value = settings.models?.[engine] || "";
    }
    const datalist = this.#root.querySelector(
      "#devspace-ai-settings-model-options"
    );
    if (datalist) {
      datalist.replaceChildren();
      const models = provider?.models?.length
        ? provider.models
        : MODEL_SUGGESTIONS[engine] || [];
      for (const model of models) {
        datalist.append(
          createElement(this.#document, "option", {
            attributes: { value: model },
          })
        );
      }
    }
    const reasoning = this.#root.querySelector(
      "#devspace-ai-settings-reasoning"
    );
    const capabilities = provider?.capabilities || {};
    const levels = Array.isArray(capabilities.reasoning)
      ? capabilities.reasoning
      : [];
    if (reasoning) {
      reasoning.replaceChildren(
        createElement(this.#document, "option", {
          text: "Provider default",
          attributes: { value: "" },
        })
      );
      for (const level of levels) {
        reasoning.append(
          createElement(this.#document, "option", {
            text: level,
            attributes: { value: level },
          })
        );
      }
      const current = settings.reasoning?.[engine] || "";
      reasoning.value = levels.includes(current) ? current : "";
      reasoning.disabled = !levels.length;
    }
    const capabilitiesText = this.#root.querySelector(
      "#devspace-ai-settings-capabilities"
    );
    if (capabilitiesText) {
      const parts = [];
      if (capabilities.tools) {
        parts.push("Browser tools");
      }
      if (capabilities.vision === true) {
        parts.push("Vision");
      } else if (capabilities.vision === false) {
        parts.push("No vision");
      }
      if (levels.length) {
        parts.push(`Reasoning: ${levels.join(", ")}`);
      } else if (capabilities.reasoning === "session") {
        parts.push("Reasoning levels come from the agent session");
      } else {
        parts.push("Reasoning: provider default");
      }
      if (capabilities.modelDiscovery === "session") {
        parts.push("Models are listed by the agent");
      } else if (capabilities.modelDiscovery === "ollama") {
        parts.push("Models come from Ollama");
      }
      capabilitiesText.textContent = parts.length
        ? parts.join(" · ")
        : "Capabilities are reported by the provider.";
    }
    const limits = settings.limits || {};
    for (const input of this.#root.querySelectorAll("[data-limit-key]")) {
      if (this.#document.activeElement === input) {
        continue;
      }
      const value = limits[input.dataset.limitKey];
      if (value !== undefined) {
        input.value = String(value);
      }
    }
    const limitNote = this.#root.querySelector(
      "#devspace-ai-settings-limit-note"
    );
    if (limitNote) {
      const task = this.#state.health?.task;
      limitNote.textContent = task
        ? `Active task: ${task.toolCalls || 0}/${task.limits?.maxToolCalls || "?"} tool calls, ${task.modelTurns || 0}/${task.limits?.maxModelTurns || "?"} turns. New values apply to the next task.`
        : "Limits are stored locally and applied by the harness when a task starts.";
    }
    this.#renderCustomEngines(settings);
    this.#renderVoiceSettings(settings);
  }

  // eslint-disable-next-line complexity
  #renderVoiceSettings(settings = {}) {
    const detail = this.#root?.querySelector("#devspace-ai-voice-detail");
    if (!detail) {
      return;
    }
    const voice = settings.voice || {};
    const healthVoice =
      this.#state.health?.voice || this.#state.voice?.speech || null;
    const configured = !!healthVoice?.configured && !healthVoice?.error;
    let status = "Not configured";
    if (voice.speechBackend === "realtime") {
      status = "Realtime off";
    } else if (configured) {
      status = "Local endpoint set";
    }
    detail.replaceChildren();
    const head = createElement(this.#document, "div", {
      className: "devspace-ai-provider-detail-head",
      children: [
        createElement(this.#document, "strong", { text: "Local Whisper" }),
        createElement(this.#document, "span", {
          className: `devspace-ai-provider-badge${configured ? " is-ready" : ""}`,
          text: status,
        }),
      ],
    });
    detail.append(head);
    const rows = [
      [
        "Speech",
        voice.speechBackend === "realtime"
          ? "Cloud realtime (disabled)"
          : "Local only",
      ],
      [
        "Endpoint",
        healthVoice?.endpoint ||
          (voice.localEndpoint ? voice.localEndpoint : "Not configured"),
      ],
      [
        "Input",
        voice.inputMode === "hands-free" ? "Hands-free VAD" : "Push to talk",
      ],
      ["Audio", "In memory only"],
    ];
    for (const [label, value] of rows) {
      detail.append(
        createElement(this.#document, "div", {
          className: "devspace-ai-provider-row",
          children: [
            createElement(this.#document, "span", { text: label }),
            createElement(this.#document, "code", { text: String(value) }),
          ],
        })
      );
    }
    if (!configured && voice.speechBackend !== "realtime") {
      const command =
        "whisper-server --host 127.0.0.1 --port 8178 --model ggml-base.bin";
      detail.append(
        createElement(this.#document, "div", {
          className: "devspace-ai-provider-command",
          children: [
            createElement(this.#document, "span", { text: "Local setup" }),
            createElement(this.#document, "code", { text: command }),
            createElement(this.#document, "button", {
              className: "devspace-ai-button devspace-ai-button-small",
              text: "Copy",
              attributes: { type: "button" },
              dataset: { aiCopy: command },
            }),
          ],
        })
      );
    }
    const note = this.#root?.querySelector("#devspace-ai-voice-note");
    if (note) {
      if (healthVoice?.error && voice.speechBackend !== "realtime") {
        note.textContent = healthVoice.error;
      } else if (!configured) {
        note.textContent =
          "Run a local whisper.cpp server on this computer and enter its loopback URL above, then Save. OpenAI-compatible /v1/audio/transcriptions endpoints also work. Cloud speech is not enabled; text mode is always available.";
      } else {
        note.textContent = voice.consent
          ? "Audio is never written to disk. Start listening with Listen, the floating orb, or Ctrl+Shift+Space. Stop, approval, handoff, window blur, and mode switches release the microphone."
          : "Allow microphone capture above and Save before listening. The microphone opens only when you start listening.";
      }
    }
    const inputMode = this.#root?.querySelector("#devspace-ai-voice-inputmode");
    if (inputMode && this.#document.activeElement !== inputMode) {
      inputMode.value =
        voice.inputMode === "hands-free" ? "hands-free" : "push-to-talk";
    }
    const language = this.#root?.querySelector("#devspace-ai-voice-language");
    if (language && this.#document.activeElement !== language) {
      language.value = voice.language || "auto";
    }
    const endpoint = this.#root?.querySelector("#devspace-ai-voice-endpoint");
    if (endpoint && this.#document.activeElement !== endpoint) {
      endpoint.value = voice.localEndpoint || "";
    }
    const consent = this.#root?.querySelector("#devspace-ai-voice-consent");
    if (consent) {
      consent.checked = !!voice.consent;
    }
  }

  #renderProviderDetail(detail, provider, settings) {
    detail.replaceChildren();
    if (!provider) {
      detail.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-settings-note",
          text: "Provider status is unavailable until the local harness starts.",
        })
      );
      return;
    }
    const status = providerStatus(provider);
    const head = createElement(this.#document, "div", {
      className: "devspace-ai-provider-detail-head",
      children: [
        createElement(this.#document, "strong", { text: provider.label }),
        createElement(this.#document, "span", {
          className: `devspace-ai-provider-badge${status === "Ready" ? " is-ready" : ""}`,
          text: status,
        }),
      ],
    });
    detail.append(head);
    if (status === "Ready" && provider.id !== this.#state.engine) {
      detail.append(
        createElement(this.#document, "button", {
          className:
            "devspace-ai-button devspace-ai-button-small devspace-ai-provider-use",
          text: "Use for new tasks",
          attributes: { type: "button" },
          dataset: { aiAction: "use-provider" },
        })
      );
    }
    const rows = [
      [
        "Binary",
        provider.path || settings.providers?.paths?.[provider.id] || "Auto",
      ],
      ["Version", provider.version || "Unknown"],
      ["Auth", provider.authMethod || "Provider CLI"],
    ];
    for (const [label, value] of rows) {
      detail.append(
        createElement(this.#document, "div", {
          className: "devspace-ai-provider-row",
          children: [
            createElement(this.#document, "span", { text: label }),
            createElement(this.#document, "code", { text: String(value) }),
          ],
        })
      );
    }
    const setup = provider.setup || {};
    const blocks = [
      ["Install", setup.installCommand],
      ["Sign in", setup.signInCommand],
    ];
    for (const [label, command] of blocks) {
      if (!command) {
        continue;
      }
      detail.append(
        createElement(this.#document, "div", {
          className: "devspace-ai-provider-command",
          children: [
            createElement(this.#document, "span", { text: label }),
            createElement(this.#document, "code", { text: command }),
            createElement(this.#document, "button", {
              className: "devspace-ai-button devspace-ai-button-small",
              text: "Copy",
              attributes: { type: "button" },
              dataset: { aiCopy: command },
            }),
          ],
        })
      );
    }
    if (setup.docsUrl) {
      detail.append(
        createElement(this.#document, "button", {
          className:
            "devspace-ai-button devspace-ai-button-small devspace-ai-provider-docs",
          text: "Open setup guide",
          attributes: { type: "button" },
          dataset: {
            aiAction: "open-setup-docs",
            aiUrl: setup.docsUrl,
          },
        })
      );
    }
    const help = provider.error || provider.hint;
    if (help) {
      detail.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-settings-note",
          text: help,
        })
      );
    }
  }

  #renderCustomEngines(settings) {
    const list = this.#root?.querySelector("#devspace-ai-custom-engines");
    if (!list) {
      return;
    }
    const custom = settings.providers?.custom || [];
    list.replaceChildren();
    if (!custom.length) {
      list.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-settings-note",
          text: "No custom engines yet. Add a local ACP agent command below.",
        })
      );
      return;
    }
    for (const entry of custom) {
      list.append(
        createElement(this.#document, "div", {
          className: "devspace-ai-custom-engine",
          children: [
            createElement(this.#document, "div", {
              children: [
                createElement(this.#document, "strong", { text: entry.label }),
                createElement(this.#document, "code", {
                  text: [entry.command, ...(entry.args || [])].join(" "),
                }),
              ],
            }),
            createElement(this.#document, "button", {
              className: "devspace-ai-button devspace-ai-button-small",
              text: "Remove",
              attributes: { type: "button" },
              dataset: { aiCustomRemove: entry.id },
            }),
          ],
        })
      );
    }
  }

  #renderComposer() {
    const send = this.#root?.querySelector('[data-ai-action="send"]');
    const stop = this.#root?.querySelector('[data-ai-action="stop"]');
    const input = this.#root?.querySelector("#devspace-ai-input");
    const engine = this.#root?.querySelector("#devspace-ai-engine-select");
    const model = this.#root?.querySelector("#devspace-ai-model");
    if (send) {
      send.hidden = this.#state.busy;
      send.disabled = this.#state.busy || !input?.value.trim();
    }
    if (stop) {
      stop.hidden = !this.#state.busy;
    }
    if (input) {
      input.disabled = this.#state.busy;
      if (this.#state.busy) {
        input.placeholder = "The agent is working…";
      } else if (this.#state.voiceMode === "voice") {
        input.placeholder = "Speak or type a request…";
      } else {
        input.placeholder = "Message the agent…";
      }
    }
    if (engine) {
      engine.disabled = this.#state.busy;
      engine.title = engine.options[engine.selectedIndex]?.textContent || "";
    }
    if (model) {
      model.disabled = this.#state.busy;
      model.title = model.value;
    }
  }

  #renderApproval() {
    const card = this.#root?.querySelector("#devspace-ai-approval");
    if (!card) {
      return;
    }
    const approval = this.#state.approvals[0];
    card.hidden = !approval;
    if (!approval) {
      return;
    }
    const reason =
      approval.reason || "The agent wants to perform a browser action.";
    const elementText = approval.element?.text
      ? ` Element: <${approval.element.tag}> ${approval.element.text}`
      : "";
    card.querySelector("#devspace-ai-approval-reason").textContent =
      `${reason}${elementText}`;
    const allowButton = card.querySelector('[data-ai-approval="allow"]');
    if (allowButton) {
      allowButton.textContent =
        approval.tool === "browser_upload" ? "Choose file…" : "Allow once";
    }
    const allowTaskButton = card.querySelector(
      '[data-ai-approval="allow_task"]'
    );
    if (allowTaskButton) {
      allowTaskButton.hidden = !!approval.sensitive;
    }
    const domainButton = card.querySelector(
      '[data-ai-approval="allow_domain"]'
    );
    if (domainButton) {
      domainButton.hidden = !!approval.sensitive;
      domainButton.disabled = !approval.domain;
      domainButton.title = approval.domain
        ? `Always allow ${approval.domain}`
        : "Always allow this site";
    }
    const target = approval.target;
    const navigation =
      approval.tool === "browser_navigate" ||
      approval.tool === "browser_tab_open";
    const destination = navigation
      ? approval.args?.url || ""
      : target?.url || "";
    card.querySelector("#devspace-ai-approval-target").textContent =
      navigation && destination
        ? `${target?.title || "Current tab"} → ${destination}`
        : destination;
    const domain = card.querySelector("#devspace-ai-approval-domain");
    if (domain) {
      domain.textContent = approval.domain || "";
      domain.hidden = !approval.domain;
    }
    const sensitive = card.querySelector("#devspace-ai-approval-sensitive");
    if (sensitive) {
      sensitive.hidden = !approval.sensitive;
    }
    this.#state.status = "waiting";
    this.#state.busy = true;
    this.#ensureTimer();
    this.#renderStatus();
    this.#renderComposer();
    this.#renderTakeover();
  }

  #renderHistory() {
    const list = this.#root?.querySelector("#devspace-ai-history");
    const empty = this.#root?.querySelector("#devspace-ai-history-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.history.length;
    for (const entry of this.#state.history) {
      const time = entry.startedAt
        ? new Date(entry.startedAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";
      const status = entry.status || "running";
      const actions = [
        createElement(this.#document, "button", {
          className: "devspace-ai-button devspace-ai-button-small",
          text: "Resume",
          attributes: { "data-ai-resume": entry.id },
        }),
      ];
      if (entry.receiptId) {
        actions.push(
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Receipt",
            attributes: { "data-ai-receipt": entry.receiptId },
          })
        );
      }
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-history-row is-${status}`,
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: entry.engineLabel || entry.engine || "Engine",
              }),
              createElement(this.#document, "small", {
                text: `${time} · ${capitalize(status)}${
                  entry.verification?.status
                    ? ` · ${capitalize(entry.verification.status)}`
                    : ""
                }`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: String(entry.prompt || "").slice(0, 240),
          }),
          createElement(this.#document, "div", {
            className: "devspace-ai-history-actions",
            children: actions,
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderHandoff() {
    const card = this.#root?.querySelector("#devspace-ai-handoff");
    if (!card) {
      return;
    }
    const handoff = this.#state.handoff;
    const visible =
      handoff &&
      handoff.status !== "returned" &&
      handoff.status !== "cancelled";
    card.hidden = !visible;
    if (!visible) {
      return;
    }
    card.querySelector("#devspace-ai-handoff-reason").textContent =
      handoff.reason || "This step needs your input.";
    const origin = card.querySelector("#devspace-ai-handoff-origin");
    origin.textContent = handoff.origin || handoff.target?.url || "";
    origin.hidden = !origin.textContent;
    const field = card.querySelector("#devspace-ai-handoff-field");
    const label =
      handoff.field?.label ||
      handoff.field?.type ||
      handoff.field?.tag ||
      "sensitive field";
    field.textContent = handoff.field
      ? `${label}${handoff.field.ref ? ` (${handoff.field.ref})` : ""} · value stays local`
      : "The current page is waiting for you.";
    const take = card.querySelector('[data-ai-handoff="take_over"]');
    const back = card.querySelector('[data-ai-handoff="hand_back"]');
    take.hidden = handoff.status === "taken";
    back.hidden = handoff.status !== "taken";
  }

  #renderReceipts() {
    const list = this.#root?.querySelector("#devspace-ai-receipts");
    const empty = this.#root?.querySelector("#devspace-ai-receipts-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.receipts.length;
    for (const receipt of this.#state.receipts) {
      const time = receipt.finishedAt
        ? new Date(receipt.finishedAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";
      const status = receipt.status || "unverified";
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-history-row is-${status}`,
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: receipt.projectName || "No project",
              }),
              createElement(this.#document, "small", {
                text: `${time} · ${capitalize(status)}${
                  receipt.verification
                    ? ` · ${receipt.verification.passed || 0}/${
                        receipt.verification.assertions || 0
                      } assertions`
                    : ""
                }`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: String(receipt.goal || "Untitled task").slice(0, 240),
          }),
          createElement(this.#document, "div", {
            className: "devspace-ai-history-actions",
            children: [
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "View receipt",
                attributes: { "data-ai-receipt": receipt.id },
              }),
            ],
          }),
        ],
      });
      list.append(row);
    }
    const checkpointList = this.#root?.querySelector(
      "#devspace-ai-checkpoints"
    );
    const checkpointEmpty = this.#root?.querySelector(
      "#devspace-ai-checkpoints-empty"
    );
    if (!checkpointList || !checkpointEmpty) {
      return;
    }
    checkpointList.replaceChildren();
    checkpointEmpty.hidden = !!this.#state.checkpoints.length;
    for (const checkpoint of this.#state.checkpoints) {
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-history-row is-paused",
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: checkpoint.projectName || "Paused task",
              }),
              createElement(this.#document, "small", {
                text: `${checkpoint.status || "paused"}${
                  Number.isFinite(checkpoint.stepIndex)
                    ? ` · step ${checkpoint.stepIndex + 1}${
                        checkpoint.totalSteps ? `/${checkpoint.totalSteps}` : ""
                      }`
                    : ""
                }`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: String(checkpoint.taskPrompt || "").slice(0, 240),
          }),
          createElement(this.#document, "div", {
            className: "devspace-ai-history-actions",
            children: [
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "Resume checkpoint",
                attributes: {
                  "data-ai-checkpoint-resume": checkpoint.taskId,
                },
              }),
            ],
          }),
        ],
      });
      checkpointList.append(row);
    }
  }

  #renderReceiptDetail() {
    const detail = this.#root?.querySelector("#devspace-ai-receipt-detail");
    if (!detail) {
      return;
    }
    const receipt = this.#state.receiptDetail;
    detail.hidden = !receipt;
    if (!receipt) {
      detail.replaceChildren();
      return;
    }
    const verification = receipt.verification || {};
    const timeline = Array.isArray(receipt.timeline)
      ? receipt.timeline.slice(-40)
      : [];
    const artifacts = Array.isArray(receipt.artifacts) ? receipt.artifacts : [];
    const batchArtifact = artifacts.find(
      artifact => artifact.type === "batch-receipt"
    );
    const batchId = batchArtifact?.fileName
      ? String(batchArtifact.fileName).replace(/\.json$/i, "")
      : "";
    detail.replaceChildren(
      createElement(this.#document, "div", {
        className: "devspace-ai-receipt-head",
        children: [
          createElement(this.#document, "strong", {
            text: `Receipt · ${capitalize(receipt.status || "unverified")}`,
          }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Close",
            attributes: { "data-ai-action": "close-receipt" },
          }),
        ],
      }),
      createElement(this.#document, "p", {
        text: String(receipt.goal || "").slice(0, 500),
      }),
      createElement(this.#document, "p", {
        className: "devspace-ai-receipt-meta",
        text: `${receipt.engineLabel || receipt.engine || ""} · ${
          receipt.projectName || "No project"
        } · verification ${verification.status || "unverified"} · ${
          verification.passed || 0
        }/${verification.assertions || 0} assertions · ${
          (receipt.approvals || []).length
        } approvals · ${(receipt.handoffs || []).length} handoffs${
          receipt.telemetry
            ? ` · ${receipt.telemetry.modelTurns || 0} turns · ${
                receipt.telemetry.snapshotCalls || 0
              } snapshots · ${receipt.telemetry.screenshotCalls || 0} shots · ${
                receipt.telemetry.settleWaitMs || 0
              } ms settle`
            : ""
        }`,
      }),
      batchArtifact
        ? createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Save verified batch as Flow",
            attributes: {
              "data-ai-flow-from-receipt": receipt.taskId || "",
              "data-ai-flow-batch": batchId,
            },
          })
        : createElement(this.#document, "span", { text: "" }),
      createElement(this.#document, "div", {
        className: "devspace-ai-receipt-timeline",
        children: timeline.map(event =>
          createElement(this.#document, "div", {
            className: `devspace-ai-receipt-event is-${event.type}`,
            children: [
              createElement(this.#document, "span", {
                className: "devspace-ai-receipt-event-type",
                text: String(event.type || "").replace(/_/g, " "),
              }),
              createElement(this.#document, "span", {
                text: receiptEventText(event),
              }),
            ],
          })
        ),
      }),
      artifacts.length
        ? createElement(this.#document, "div", {
            className: "devspace-ai-receipt-artifacts",
            children: artifacts.map(artifact =>
              createElement(this.#document, "code", {
                text: `${artifact.type || "artifact"}: ${
                  artifact.path || artifact.fileName || ""
                }`,
              })
            ),
          })
        : createElement(this.#document, "span", { text: "" })
    );
  }

  #renderFlows() {
    const list = this.#root?.querySelector("#devspace-ai-flows");
    const empty = this.#root?.querySelector("#devspace-ai-flows-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.flows.length;
    for (const flow of this.#state.flows) {
      let lastRun = "never run";
      if (flow.lastRun) {
        lastRun = flow.lastRun.ok ? "last run verified" : "last run failed";
      }
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-history-row is-flow",
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: flow.name || "Untitled flow",
              }),
              createElement(this.#document, "small", {
                text: `v${flow.version || 1} · ${
                  flow.projectName || "No project"
                } · ${lastRun}`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: `${flow.steps || 0} steps · ${
              flow.assertions || 0
            } assertions · ${flow.inputs || 0} inputs · ${
              flow.origin || ""
            } · ${flow.risk || "write"}`,
          }),
          createElement(this.#document, "div", {
            className: "devspace-ai-history-actions",
            children: [
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "View",
                attributes: { "data-ai-flow-view": flow.id },
              }),
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "Run",
                attributes: { "data-ai-flow-run": flow.id },
              }),
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "Export",
                attributes: { "data-ai-flow-export": flow.id },
              }),
              createElement(this.#document, "button", {
                className: "devspace-ai-button devspace-ai-button-small",
                text: "Delete",
                attributes: { "data-ai-flow-delete": flow.id },
              }),
            ],
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderMemory() {
    const list = this.#root?.querySelector("#devspace-ai-memory");
    const empty = this.#root?.querySelector("#devspace-ai-memory-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    const results = this.#state.memoryResults || [];
    empty.hidden = !!results.length;
    empty.textContent = this.#state.memoryQuery
      ? "No cited local context matched this project."
      : "Search project memory to see cited sources.";
    for (const result of results) {
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-history-row is-memory",
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: result.title || result.url || "Local memory",
              }),
              createElement(this.#document, "small", {
                text: `${result.kind || "page"} · ${
                  result.timestamp
                    ? new Date(result.timestamp).toLocaleString()
                    : ""
                }`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: String(result.snippet || "").slice(0, 420),
          }),
          createElement(this.#document, "code", {
            text: result.citation || result.url || "",
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderFlowDetail() {
    const detail = this.#root?.querySelector("#devspace-ai-flow-detail");
    if (!detail) {
      return;
    }
    const flow = this.#state.flowDetail;
    detail.hidden = !flow;
    if (!flow) {
      detail.replaceChildren();
      return;
    }
    const inputs = Array.isArray(flow.inputs) ? flow.inputs : [];
    const steps = Array.isArray(flow.steps) ? flow.steps : [];
    const editor = createElement(this.#document, "textarea", {
      className: "devspace-ai-flow-editor",
      attributes: {
        id: "devspace-ai-flow-json",
        rows: "8",
        spellcheck: "false",
        "aria-label": "Flow steps JSON",
      },
    });
    editor.value = JSON.stringify({ steps, inputs }, null, 2);
    detail.replaceChildren(
      createElement(this.#document, "div", {
        className: "devspace-ai-receipt-head",
        children: [
          createElement(this.#document, "strong", {
            text: `${flow.name || "Flow"} · v${flow.version || 1}`,
          }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Close",
            attributes: { "data-ai-flow-close": "1" },
          }),
        ],
      }),
      createElement(this.#document, "p", {
        className: "devspace-ai-receipt-meta",
        text: `${flow.origin || ""} · ${flow.steps?.length || 0} steps · ${
          flow.assertions?.length || 0
        } assertions · ${inputs.filter(input => input.secret).length} secret slots · risk ${
          flow.risk || "write"
        }`,
      }),
      createElement(this.#document, "div", {
        className: "devspace-ai-receipt-artifacts",
        children: steps.map((step, index) =>
          createElement(this.#document, "code", {
            text: `${index + 1}. ${step.op} · ${
              step.target?.selector ||
              step.target?.name ||
              step.target?.role ||
              step.text ||
              step.kind ||
              ""
            }${step.risk === "write" ? " · side effect" : ""}`,
          })
        ),
      }),
      editor,
      createElement(this.#document, "div", {
        className: "devspace-ai-approval-actions",
        children: [
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Save steps",
            attributes: { "data-ai-flow-save": flow.id },
          }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Run",
            attributes: { "data-ai-flow-run": flow.id },
          }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Export",
            attributes: { "data-ai-flow-export": flow.id },
          }),
        ],
      })
    );
  }

  #renderAllowedDomains() {
    const list = this.#root?.querySelector("#devspace-ai-domain-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.#state.sitePolicies.length) {
      list.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-domain-empty",
          text: "No site policies yet.",
        })
      );
      return;
    }
    for (const policy of this.#state.sitePolicies) {
      const policyDecisionLabel = policy.decision === "deny" ? "Deny" : "Allow";
      const scopeLabel = policy.scope === "session" ? "Session" : "Always";
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-domain-row is-${policy.decision}`,
        attributes: { "data-ai-policy-row": policy.origin },
        children: [
          createElement(this.#document, "span", {
            className: "devspace-ai-domain-origin",
            text: policy.origin,
            attributes: { title: policy.origin },
          }),
          createElement(this.#document, "span", {
            className: `devspace-ai-policy-badge is-${policy.decision}`,
            text: policyDecisionLabel,
          }),
          createElement(this.#document, "span", {
            className: "devspace-ai-policy-scope",
            text: scopeLabel,
            attributes: {
              title:
                policy.scope === "session"
                  ? "Clears when DEVSPACE closes"
                  : "Saved across restarts",
            },
          }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Remove",
            attributes: {
              "data-ai-domain-remove": policy.origin,
              "aria-label": `Remove ${policyDecisionLabel.toLowerCase()} policy for ${policy.origin}`,
            },
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderPlan() {
    const list = this.#root?.querySelector("#devspace-ai-plan");
    const empty = this.#root?.querySelector("#devspace-ai-plan-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.plan.length;
    for (const entry of this.#state.plan) {
      const item = entry || {};
      const status = item.status || item.state || "pending";
      const text =
        typeof item === "string"
          ? item
          : item.content || item.title || item.text || item.step || "Plan step";
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-plan-row is-${status}`,
        children: [
          createElement(this.#document, "span", {
            className: "devspace-ai-plan-dot",
          }),
          createElement(this.#document, "span", {
            className: "devspace-ai-plan-text",
            text,
          }),
          createElement(this.#document, "small", {
            text: statusLabel(status),
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderAudit() {
    const list = this.#root?.querySelector("#devspace-ai-audit");
    const empty = this.#root?.querySelector("#devspace-ai-audit-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    const entries = [...this.#state.audit].reverse();
    const count = this.#root?.querySelector("#devspace-ai-audit-count");
    if (count) {
      count.textContent = `${this.#state.audit.length} action${
        this.#state.audit.length === 1 ? "" : "s"
      }`;
    }
    empty.hidden = !!entries.length;
    for (const entry of entries) {
      const time = entry.ts
        ? new Date(entry.ts).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        : "";
      let duration = "";
      if (entry.durationMs !== undefined) {
        duration = `${entry.durationMs} ms`;
      } else if (entry.ok === false) {
        duration = "Failed";
      }
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-audit-row ${
          entry.ok === false ? "is-failed" : ""
        }`,
        children: [
          createElement(this.#document, "small", {
            className: "devspace-ai-audit-time",
            text: time,
          }),
          createElement(this.#document, "strong", {
            text: toolLabel(entry.tool || "action"),
          }),
          createElement(this.#document, "span", {
            className: "devspace-ai-audit-decision",
            text: decisionLabel(entry.decision),
          }),
          createElement(this.#document, "small", {
            className: "devspace-ai-audit-duration",
            text: duration,
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderActivity() {
    const list = this.#root?.querySelector("#devspace-ai-activity");
    const empty = this.#root?.querySelector("#devspace-ai-activity-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.tools.length;
    for (const tool of [...this.#state.tools].reverse()) {
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-activity-row is-${tool.status || "running"}`,
      });
      row.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-activity-dot",
        }),
        createElement(this.#document, "strong", {
          text: toolLabel(tool.name),
        })
      );
      const summary = toolSummary(tool.name, tool.input);
      if (summary) {
        row.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-activity-summary",
            text: summary,
          })
        );
      }
      let duration = "";
      if (tool.finishedAt && tool.startedAt) {
        duration = `${Math.max(0, tool.finishedAt - tool.startedAt)} ms`;
      } else if (tool.status === "running") {
        duration = "Running";
      }
      row.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-activity-time",
          text: duration,
        })
      );
      list.append(row);
    }
  }

  #renderActivityCount() {
    const count = this.#root?.querySelector("#devspace-ai-activity-count");
    if (count) {
      const pending =
        this.#state.tools.filter(tool => tool.status === "running").length +
        this.#state.approvals.length;
      count.textContent = String(this.#state.tools.length);
      count.classList.toggle("is-pending", pending > 0);
    }
  }

  #renderContextList() {
    const list = this.#root?.querySelector("#devspace-ai-context-list");
    if (!list) {
      return;
    }
    const context = this.#state.context;
    const health = this.#state.health;
    const providers =
      Array.isArray(health?.providers) && health.providers.length
        ? health.providers
        : Object.values(health?.engines ?? {}).filter(Boolean);
    const engine = providers.find(item => item.id === this.#state.engine);
    let engineStatus = "Not ready";
    if (engine?.error) {
      engineStatus = engine.error;
    } else if (!engine?.installed) {
      engineStatus = "Not installed";
    } else if (engine.browserTools === false) {
      engineStatus = "Not enabled";
    } else if (!engine.signedIn) {
      engineStatus = "Sign in required";
    } else {
      engineStatus = "Ready";
    }
    const rows = [
      ["Project", context?.projectName || "No project"],
      ["Active tab", context?.tabTitle || "No active tab"],
      ["URL", context?.tabUrl || "No URL"],
      ["Identity", context?.identityName || "Browser default"],
      ["Agent scope", context?.tabId ? "Current tab only" : "No tab"],
      ["Engine", engine?.label || this.#state.engine],
      ["Auth", engine?.authMethod || "—"],
      ["Engine status", engineStatus],
      ["Approval mode", modeLabel(this.#state.mode)],
      ["Screenshot privacy", "Sensitive fields redacted"],
      ["Uploads", "Native file picker"],
      ["Site policies", this.#sitePolicySummary()],
      ["Harness", capitalize(this.#state.harness)],
      ["Data folder", health?.dataDir || "Profile/devspace/ai"],
    ];
    list.replaceChildren();
    for (const [label, value] of rows) {
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-context-row",
        children: [
          createElement(this.#document, "strong", { text: label }),
          createElement(this.#document, "span", { text: value }),
        ],
      });
      list.append(row);
    }
    if (engine?.hint && providerStatus(engine) !== "Ready") {
      list.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-context-hint",
          text: engine.hint,
        })
      );
    }
    list.append(
      createElement(this.#document, "div", {
        className: "devspace-ai-provider-heading",
        text: "Providers",
      })
    );
    list.append(this.#createProviderList(providers));
  }

  #createProviderList(providers) {
    const list = createElement(this.#document, "div", {
      className: "devspace-ai-provider-list",
    });
    for (const provider of providers) {
      const status = providerStatus(provider);
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-provider-row",
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-provider-head",
            children: [
              createElement(this.#document, "strong", {
                text: provider.label,
              }),
              createElement(this.#document, "small", { text: status }),
            ],
          }),
        ],
      });
      if (status !== "Ready" && provider.hint) {
        row.append(
          createElement(this.#document, "p", {
            text: provider.hint,
          })
        );
      }
      list.append(row);
    }
    return list;
  }
}
