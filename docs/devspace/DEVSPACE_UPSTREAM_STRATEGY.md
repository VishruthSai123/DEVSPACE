# DEVSPACE Upstream Maintenance Strategy

## Remotes

```text
origin    https://github.com/VishruthSai123/DEVSPACE.git
upstream  https://github.com/zen-browser/desktop.git
```

`dev` mirrors upstream `dev`. `main` is the production branch. `develop` is the
integrated development branch. Feature work lands on `feature/*`; upstream
integration uses `upstream-sync/<date>`. Release stabilization uses
`release/<version>`; urgent production corrections use `hotfix/<version>`.

The fork's GitHub default branch is `main`.

## Sync procedure

```powershell
git fetch upstream dev
git switch develop
git merge --no-edit upstream/dev
# resolve conflicts, then:
npm ci
npm run typecheck
npm run test:devspace
python scripts/apply_devspace_brand.py
node scripts/devspace_branding.mjs
python scripts/devspace_branding_icons.py
npm run import
npm run build
npm test
git push origin develop
```

For production:

```powershell
git switch main
git merge --no-edit develop
git tag devspace-<version>
git push origin main --tags
```

Do not merge upstream directly into `main` without an integration branch and
tests. Never force-push shared branches. Preserve upstream license/notice files.

## Conflict strategy

- Product code is isolated in `src/zen/devspace/`.
- Upstream integration is mostly additive includes and one initialization hook.
- The URL-bar provider changes are small and reviewable.
- Branding is generated from `configs/branding-src/devspace` and a checked-in script.
- Localization brand replacement is a repeatable script, not a manual edit.
- Engine changes are represented as patches under `src/**/*.patch`; never treat
  `engine/` as the source of truth.
- If an upstream patch conflicts, prefer the upstream implementation and
  reapply only the DEVSPACE extension point.
- Record every upstream commit chosen for a release and every security fix that
  lands after it.

## Security update handling

- Track Firefox security releases and Zen's stable branch.
- Security updates take priority over feature work.
- Cherry-pick or merge the first patched upstream stable commit into a
  `hotfix/*` branch, run the engine-independent tests, build, smoke test, and
  publish a signed update.
- Never publish a build with automatic updates disabled as if it were a
  maintained secure channel. The owner must configure signing and an update host.

## Regression policy

- `npm run typecheck`, `npm run test:devspace` on every sync.
- `npm run lint` after engine import.
- Browser mochitests under `src/zen/tests/devspace/`.
- Manual smoke test of projects, identities, resources, snapshots, dashboard,
  command palette, tab manager, private browsing and themes for each release.
- Full Gecko test suite for security-sensitive changes.

## Fork-specific technical debt

2. Localization quality pass after automated brand replacement.
3. Windows installer signing and update host configuration.
4. Full per-tab memory presentation only if Gecko exposes reliable data.
5. Replace/clear the upstream welcome video from the final brand asset set.
6. Keep upstream Zen-hosted services disabled unless a DEVSPACE-operated
   equivalent is explicitly approved.
