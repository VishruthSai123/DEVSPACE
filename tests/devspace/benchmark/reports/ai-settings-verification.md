# DEVSPACE AI settings and limits verification

Captured 2026-12-15 on the local Windows preview profile/build.

## Automated

```text
npm run typecheck                         passed
npm run tokens -- --check                 passed
npm run test:devspace                     31/31 passed
mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
                                          0 errors, 0 warnings
mach mochitest --headless zen/tests/devspace
                                          205 passed, 0 failed, 5 todo
                                          (210 subtests, 211 checks)
```

The Node suite includes `devspace_ai_settings.test.mjs`:

- production defaults 80/15/40/40/4/3
- clamping of every limit to its hard ceiling
- rejection of unsafe provider paths, disabled IDs, and custom commands
- settings v2 migration from older files
- `/health` reflects limits, disabled providers, custom paths, and custom engines
- batch/parallel policy ceilings and MCP schema ceilings

The browser mochitest includes `test_ai_settings_surface_is_wired`:

- settings view and menu route are mounted
- all six limit fields and provider/model/reasoning/custom-engine controls exist
- the tool-call limit is filled from persisted settings
- saving 123 persists and refreshes the form
- Restore defaults returns 80

## Provider setup evidence

The settings view exposes readiness, version, resolved binary, auth method,
install command, sign-in command, Copy actions, and a setup-guide link for every
detected provider. The harness reports the same metadata from `/health` with
`setup` and `capabilities` on each provider.

Invalid overrides fail closed and remain visible:

- a missing custom Claude path reports `The configured binary ... was not found`
- a disabled provider reports `disabled` and cannot be selected for a task
- a custom ACP command that is not installed reports `command was not found`

## Limits enforcement evidence

- `/health` returns the effective limits and the current task's tool-call/turn
  usage.
- The harness clamps a hand-edited `settings.json`; it cannot disable a ceiling.
- `browser_act` rejects a batch above `batchMaxSteps`.
- `browser_parallel_read` rejects a list above `parallelReadUrls` and passes
  `parallelReadConcurrency` to the bridge.
- Tool-call and task-time errors name the configured limit and point to AI
  settings.

Raw logs are local `artifacts/devspace-ai-settings-*.log`; this summary is the
committed evidence.
