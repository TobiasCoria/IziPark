# Mobile Home Foundation

## Goal

Create the first production-oriented React Native milestone for iOS and Android: a maintainable Expo application shell with typed navigation, design foundations, reusable UI components, and a destination-first Home experience backed only by deterministic fictitious data.

## User decisions

- Repository: `hito2026/easypark`.
- Work in an isolated worktree so the existing dirty Help/Buzz checkout remains untouched.
- Base commit: `3d0ee1329fc3e3595fceb74aa9b306741a470377`, the verified Expo scaffold.
- First milestone: `Base + Inicio`.
- Platforms: iOS and Android; Expo Web is outside this milestone.

## Scope

### Included

- Typed navigation shell suitable for adding later product screens.
- Theme tokens and reusable primitives for spacing, color, typography, surfaces, buttons, and inputs.
- Safe-area-aware Home screen.
- Destination-first search using local fictitious fixtures.
- Deterministic filtering/ranking and explicit empty state.
- Clear supply labels distinguishing reservable private parking from traditional/street guidance.
- Unit tests for pure search behavior and proportionate component/shell checks where runnable.
- Documentation for local mobile development and the first milestone boundary.

### Excluded

- Backend/API calls, authentication, accounts, persistence, analytics, remote AI, geolocation, maps, live availability, checkout, payment, holds, reservations, receipts, sessions, notifications, or production pricing.
- Expo Web support.
- Reimplementation of the uncommitted Help/DOCX slice in the original checkout; navigation must leave a clean integration seam for it.

## Tasks

### T001 — Establish the mobile application shell

- [x] Confirm Expo-compatible navigation versions from the scaffold and official package guidance.
- [x] Add native-stack navigation and safe-area dependencies.
- [x] Create typed route definitions and an application navigator.
- [x] Keep future routes explicit without presenting nonfunctional production actions.

Acceptance checks:

- App root renders through the navigator.
- Route params are typed.
- iOS and Android entry points share the same shell.
- No hidden backend or platform-specific service is introduced.

### T002 — Create design foundations

- [x] Define theme tokens for colors, spacing, radius, typography, and elevation.
- [x] Add small reusable primitives needed by Home.
- [x] Provide visible focus/press states and accessible labels.

Acceptance checks:

- Home does not hardcode repeated design values.
- Touch targets and text contrast are suitable for mobile review.
- Components expose intent rather than product-specific side effects.

### T003 — Build destination-first Home

- [x] Define typed fictitious parking fixtures and pure search/ranking logic.
- [x] Observe a failing test before implementing deterministic search behavior.
- [x] Build Home with destination input, suggested destinations, ranked result cards, supply labels, and empty state.
- [x] Keep private reservable options visibly distinct from traditional/street guidance.

Acceptance checks:

- A known destination yields deterministic ranked results.
- Unknown text yields an honest empty state.
- Reservable labels do not imply real-time availability or payment.
- Traditional/street options do not expose reservation or checkout actions.

### T004 — Document the milestone

- [x] Explain how to run the Expo app for iOS and Android.
- [x] Document the local-only data boundary and non-goals.
- [x] Identify the seam for later Help integration and the next vertical slice.

### T005 — Align and format the Expo candidate

- [x] Align Expo, React, React Native, and React types to the installed Expo SDK recommendations.
- [x] Format every changed source and test file with the repository formatter.
- [x] Re-run the Expo compatibility check without suppressing warnings.

Acceptance checks:

- `expo install --check` exits successfully.
- `npm run format:check` exits successfully.
- Dependency alignment remains scoped to the mobile SDK peer set.

### T006 — Verify the delivery candidate

- [x] Run focused tests, typecheck, lint, formatting, build, and repository tests.
- [x] Run native iOS/Android Expo export and a bounded Metro smoke without claiming device rendering.
- [x] Obtain independent verification and attempt native review, recording unavailable support honestly.
- [x] Commit and push the tracker plus three authorized review slices, and open their PRs.
- [ ] Merge and release require separate explicit authorizations.

## Testing configuration

- TDD applies to the pure destination normalization, filtering, supply classification, and ranking behavior.
- Vitest is the existing deterministic unit runner.
- TypeScript, ESLint, Prettier, and workspace build commands remain repository gates.
- Manual Expo smoke testing requires an iOS simulator or Android emulator/device; unavailable environments must be reported rather than inferred as passing.

## Progress

- 2026-10-03: User selected `easypark`, isolated worktree, `Base + Inicio`, and iOS + Android.
- 2026-10-03: Worktree `../easypark-mobile-home` created from verified scaffold commit `3d0ee1329fc3e3595fceb74aa9b306741a470377` on branch `feat/mobile-home-foundation`.
- 2026-10-03: T001 added a typed React Navigation native stack and safe-area shell without product behavior.
- 2026-10-03: T002 added accessible design foundations; T003 delivered the deterministic destination-first Home using shared parking supply contracts.
- 2026-10-03: T004 added runnable Expo workspace commands and a progressive mobile development guide.
- 2026-10-03: Independent verification blocked delivery on formatting and Expo SDK peer mismatches; T005 was added rather than accepting or suppressing those failures.
- 2026-10-03: T005 aligned the four SDK peers and closed the repository formatting gate.
- 2026-10-03: Re-verification found hoisted pre-alignment React/React Native runtimes still serving React Navigation despite the workspace pins.
- 2026-10-03: T005 enforced one runtime/type tree across the workspace and closed the duplicate React/RN blocker.
- 2026-10-03: Final re-verification found duplicate safe-area and screens native packages between the mobile workspace and hoisted React Navigation.
- 2026-10-03: T005 deduplicated the native navigation packages; independent verification then returned PASS for the complete candidate.
- 2026-10-03: Issue #6 was created and explicitly approved; the authorized feature chain was published as draft tracker #7 with child PRs #8, #9, and #10. No PR was merged.

## Evidence

- Official React Navigation guidance supports `@react-navigation/native`, `@react-navigation/native-stack`, `react-native-screens`, and `react-native-safe-area-context`; Expo's installer selected SDK-compatible native versions.
- `npm run build --workspace @easypark/contracts`: passed.
- `npm run typecheck --workspace @easypark/mobile`: passed.
- `npm run build --workspace @easypark/mobile`: passed.
- Focused ESLint on changed TypeScript files: passed.
- `npx expo install --check` accepted the navigation-native packages but remains nonzero because the pre-existing scaffold declares Expo, React, React Native, and React types as `latest`; this was not introduced by T001.
- npm reported 23 existing audit findings; dependency remediation was not broadened into this milestone.
- T002 added typed theme tokens plus accessible screen, text, surface, input, and action primitives. Mobile typecheck/build, focused ESLint, and diff checks passed; native visual/accessibility behavior still needs simulator/device review.
- T003 RED: the focused Home suite failed because the search module did not exist; GREEN: six deterministic search/supply tests passed after implementation.
- Contract-alignment RED: three tests failed against the parallel mobile taxonomy; GREEN: all six passed after Home adopted shared `ParkingSupplyKind` and `ParkingOptionSummary` fields.
- Home fixtures are fictitious, search is case/diacritic insensitive, ranking uses match quality then distance and ID, and unknown text yields an honest empty state.
- Focused mobile tests, typecheck, build, repository lint, and diff checks passed after T003. Generated `.vitest/` cache artifacts were removed and are not part of the candidate.
- T004 added `start`, `ios`, and `android` workspace scripts plus `docs/mobile/development.md`; Prettier, repository lint, script inspection, and diff checks passed.
- Documentation explicitly avoids claiming a simulator/device render and records the typed navigator as the later Help/DOCX integration seam.
- Independent verification initially blocked on eight unformatted files and four Expo SDK peer mismatches.
- T005 aligned Expo `57.0.25 → 57.0.26`, React `19.3.0 → 19.2.3`, React Native `0.87.1 → 0.86.3`, and React types `19.3.0 → 19.2.18`; `expo install --check` then passed.
- T005 formatted the candidate and normalized nullable `disabled` handling for the aligned React Native types. Mobile tests/typecheck/build, repository lint, Expo compatibility, and the full formatting gate passed.
- Generated `.vitest/` and `.expo/` cache artifacts were removed after checks and are not part of the candidate.
- Re-verification passed every configured gate and a bounded offline Metro smoke, but runtime resolution still exposed React `19.3.0` / React Native `0.87.1` through React Navigation alongside the SDK-aligned React `19.2.3` / React Native `0.86.3`; this was treated as a blocking duplicate-runtime risk.
- T005 added minimal root overrides for React `19.2.3` and React Native `0.86.3`; `npm ls` and resolution probes then confirmed one runtime tree for mobile, React Native, and React Navigation.
- Hoisting React Native exposed the mobile-only React type package as a declaration-resolution gap. A root development-only `@types/react@~19.2.4` declaration resolved to `19.2.18`; root, mobile, React Native, and React Navigation now resolve the same React types.
- After runtime/type deduplication, mobile typecheck/tests/build, Expo compatibility, repository lint/format, and diff checks all passed. Audit findings remain outside this milestone.
- Final re-verification confirmed the unified React/RN/type tree but initially blocked on `react-native-safe-area-context` resolving as both `5.7.0` and `5.10.1`, and `react-native-screens` as both `4.26.2` and `4.28.0`.
- T005 extended the minimal overrides to safe-area `5.7.0` and screens `4.26.2`; npm trees and root/mobile/React Navigation/native-stack probes now resolve one physical aligned copy of all five runtime/native packages.
- Final independent verification returned PASS: formatting, lint, typecheck, API/mobile tests, build, focused mobile tests, Expo compatibility, dependency trees, resolution probes, Metro lifecycle, and diff hygiene passed.
- Parent verification additionally exported iOS and Android bundles successfully to temporary directories; no repository export artifact remains.
- Active LSP diagnostics reported no errors across the changed mobile source/test batch; one clean file was unconfirmed only because its server is silent on clean re-checks.
- Native review inspection was attempted and blocked with `native-status-package-binary-missing`; no lineage or mutation was created.
- `npm audit --omit=dev` reports 31 high and 7 moderate advisories in the Expo/React Native toolchain, with suggested fixes largely requiring incompatible major downgrades. No critical advisory is reported; remediation is a separate dependency-maintenance decision.
- `npm ci` was later rerun from the committed lockfile on the exact Home slice; repository gates, six focused mobile tests, Expo compatibility, dependency probes, and iOS/Android exports passed.
- Slice verification: shell head `e942134` passed independently; Home head `4988734` passed independently; the complete candidate passed independent verification before publication.
- Delivery commits: tracker `c55d38d`, shell foundation `a51dcd8` + `e942134`, Home behavior `fa59df4` + chain alignment `4988734`, and documentation `a5be29c` + chain synchronization `64ca53a`.
- Delivery chain: approved issue #6; draft tracker PR #7; shell PR #8; Home PR #9; development guide PR #10. The tracker targets `feat/bootstrap-technical-scaffold` / PR #4, which remains dependent on PR #2.
- Review budget: tracker 154 lines; shell 1,463 changed lines (904 generated lockfile churn, 559 cohesive source/config); Home 555 cohesive behavior/test lines; guide 118 changed lines including this evidence update. One honest split preserved autonomous executable slices; no repository size-exception policy or label was used.
- No simulator, emulator, or physical-device render was available. Native visual layout, safe areas, transitions, touch/focus feedback, VoiceOver/TalkBack, and contrast remain manual device checks.
