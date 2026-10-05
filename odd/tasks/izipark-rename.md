# Izipark rename

## Goal

Rename the current EasyPark product, codebase, packages, native application identity, and GitHub repository to Izipark without rewriting historical commits, issues, pull requests, or completed ODD records.

## Naming contract

- User-facing brand: `Izipark`.
- Technical identifiers, files, slugs, schemes, repository, and package scope: lowercase `izipark`.
- npm packages: `@izipark/api`, `@izipark/mobile`, and `@izipark/contracts`.
- API service identifier: `izipark-api`.
- Expo slug and scheme: `izipark`.
- iOS bundle identifier and Android package: `com.hito2026.izipark`.
- GitHub target: `hito2026/izipark`.

## Constraints

- Preserve Git history, commit hashes/messages, existing issue/PR content, and completed historical ODD records.
- Preserve external integration identifiers such as `devman-easypark` until their consumers are verified separately.
- Implement the code/content rename in one new reviewable PR stacked on the current mobile guide branch.
- Do not merge the rename PR or existing chain without separate authorization.
- Rename the GitHub repository only after an explicit target-bound authorization and update local remotes afterward.
- Use Git-aware worktree moves for active local paths; do not rename linked worktree directories with raw filesystem moves.

## Tasks

### T001 — Establish the Izipark application identity

- [x] Add a failing assertion for the new API service identity before changing implementation.
- [x] Add Expo configuration with `Izipark`, `izipark`, and `com.hito2026.izipark` identities.
- [x] Replace current user-facing product labels with `Izipark`.

Acceptance checks:

- API health reports `izipark-api`.
- Expo configuration resolves the expected name, slug, scheme, bundle identifier, and Android package.
- No current runtime UI displays `EasyPark`.

### T002 — Rename technical packages atomically

- [x] Rename the root project and all workspace package scopes to lowercase `izipark`.
- [x] Update imports, scripts, workspace dependencies, and tests in the same unit.
- [x] Regenerate and verify the lockfile without unrelated dependency upgrades.

Acceptance checks:

- npm resolves all three local workspaces under `@izipark/*`.
- No current source/config import references `@easypark/*`.
- `npm ci` succeeds from the regenerated lockfile.

### T003 — Update current documentation

- [x] Replace current product and repository references with Izipark/izipark.
- [x] Preserve completed historical ODD files and external integration identifiers.
- [x] Document the rename boundary and compatibility behavior.

Acceptance checks:

- Current README, product, architecture, and mobile development docs use the naming contract.
- Historical ODD records remain factually unchanged.
- A repository-wide search reports only explicitly allowed historical/external references.

### T004 — Verify the complete rename

- [x] Run formatting, lint, typecheck, repository tests, and build.
- [x] Run Expo configuration/compatibility checks and iOS/Android exports.
- [x] Verify npm workspace resolution, lockfile consistency, and repository search exclusions.
- [x] Obtain independent verification and attempt native review when available.

### T005 — Publish the migration safely

- [x] Commit and push the rename branch after verification and explicit publication authorization.
- [x] Open one rename PR based on the mobile guide branch with the approved issue linkage and exactly one type label.
- [x] Rename the GitHub repository only with explicit authorization, then update the shared local remote.
- [ ] Move or recreate active local worktrees with Git-aware commands only when the current session can be safely rebound.
- [ ] Merge remains separately authorized.

## Testing configuration

- TDD applies to the observable API service identity.
- Workspace dependency renaming is verified through `npm ci`, npm workspace listings, typecheck, tests, and build.
- Expo identity is verified through resolved configuration plus native exports; simulator/device validation remains dependent on installed native toolchains.

## Progress

- 2026-10-03: User selected full product/code/GitHub migration, user-facing `Izipark`, lowercase technical identifiers, and preserved history.
- 2026-10-03: User selected native identifiers `com.hito2026.izipark` and preservation of external `devman-easypark` integration names.
- 2026-10-03: Inventory found 66 tracked occurrences across 18 files, three workspace packages, one API service identifier, and no pre-existing Expo/native application identity.
- 2026-10-03: T001 RED changed only the API health expectation; `npm test --workspace @easypark/api -- health.test.ts` failed because the implementation returned `easypark-api` instead of `izipark-api`.
- 2026-10-03: T001 GREEN passed with `izipark-api`; resolved Expo configuration reports `Izipark`, `izipark`, scheme `izipark`, and both native identifiers as `com.hito2026.izipark`.
- 2026-10-03: T002 renamed the root and three workspace packages atomically. `npm install --ignore-scripts` changed only local workspace names/links in the lockfile; `npm ci` and workspace resolution succeeded without unrelated dependency upgrades.
- 2026-10-03: T003 updated current product, architecture, mobile, and repository guidance. Completed historical ODD records, the worktree path, and `devman-easypark` remain unchanged by design.
- 2026-10-03: User explicitly authorized issue approval, commit, repository rename, remote update, push, and PR creation without merge or active worktree moves.
- 2026-10-03: Created approved issue #11, committed the migration as `1463618`, renamed the private repository to `hito2026/izipark`, updated the shared `origin`, pushed `chore/izipark-rename`, and opened PR #12 with `type:chore`.

## T001–T003 evidence

- Focused GREEN: `npm test --workspace @izipark/api -- health.test.ts` passed (1 test).
- Expo identity: `npm exec --workspace @izipark/mobile -- expo config --json` resolved the required name, slug, scheme, iOS bundle identifier, and Android package.
- Workspace identity: `npm ls --workspaces --depth=0` resolved `@izipark/api`, `@izipark/mobile`, and `@izipark/contracts`, with both consumers linked to the renamed contracts workspace.
- Lockfile: `git diff -- package-lock.json` contains only root/workspace package names, local dependency names, and local workspace link key renames.
- Repository search: remaining old-name references are limited to completed historical ODD evidence, explicit migration/boundary text in this task and the README, the preserved external integration identifier, and unchanged local worktree metadata. No current runtime, package, import, script, or current product documentation reference uses the old name.
- Verification: `npm ci`, formatting, lint, typecheck, tests, build, Expo compatibility, iOS/Android exports, and `git diff --check` passed. Generated Vitest, Expo, and build artifacts were removed from the repository worktree after verification.
- Initial independent verification blocked only on a premature README repository claim and stale artifact evidence. Both were corrected without changing the naming contract.
- Closure verification returned PASS for the complete rename candidate. Native review inspection was attempted and blocked with `native-status-package-binary-missing`; no lineage or mutation was created.
- Native iOS/Android exports pass, but simulator/device rendering remains blocked until the interactive Xcode and Android SDK setup is complete.
- Remote verification: `gh repo view hito2026/izipark` reports the private repository with default branch `main`; existing PR #10 survived the rename; `origin` now uses `https://github.com/hito2026/izipark.git`.
- Publication: approved issue #11 and PR #12 (`type:chore`) link the rename as a 231-line follow-up to PR #10. No merge was performed.
