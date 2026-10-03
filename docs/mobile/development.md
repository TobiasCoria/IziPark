# Run the mobile Home milestone

The Expo mobile workspace provides a local, read-only Home experience for iOS and Android. Use this guide to launch it, understand its data boundary, and choose the next integration point.

## Quick path

### Prerequisites

- Node.js 22 and npm 10.
- Dependencies installed from the repository root with `npm ci`.
- For iOS: macOS, Xcode, and an installed iOS Simulator runtime.
- For Android: Android Studio and a running emulator, or an Android device with a compatible Expo Go version.

### Start iOS or Android

Run one command from the repository root:

```sh
npm run ios --workspace @easypark/mobile
# or
npm run android --workspace @easypark/mobile
```

To choose a target interactively or connect Expo Go on a physical device, run:

```sh
npm run start --workspace @easypark/mobile
```

Then use Expo's terminal prompt (`i` for iOS or `a` for Android), or scan the displayed QR code with a compatible device. These commands start the Expo development server; they do not prove that a simulator or device rendered the app.

## What this milestone does

The current `Base + Inicio` milestone:

- starts in a typed React Navigation native stack with a safe-area-aware Home screen;
- searches a fixed set of suggested Buenos Aires destinations;
- normalizes text and ranks matching options deterministically;
- distinguishes private demo supply from traditional and street guidance; and
- shows honest read-only and empty states without exposing checkout actions.

## Data boundary and non-goals

All destinations, addresses, distances, supply details, and availability language are deterministic fictitious fixtures in the mobile package. Nothing is fetched, persisted, inferred from the device, or suitable for a real parking decision.

This milestone intentionally excludes:

- backend or remote AI calls;
- authentication, accounts, persistence, analytics, and notifications;
- geolocation, maps, live availability, and production pricing;
- holds, reservations, checkout, payments, receipts, and active sessions; and
- Expo Web support.

## Checks

Run these repository checks from the root before handing off mobile changes:

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

A native visual and interaction check still requires an available simulator, emulator, or physical device. Record that check separately; do not infer it from TypeScript, tests, or the Expo development server starting.

## Troubleshooting

### A simulator or device does not open

- Start the iOS Simulator from Xcode or boot an Android emulator before running the platform command.
- Run the interactive `start` command and press `i` or `a` after the target is ready.
- For a physical device, install Expo Go, keep the computer and device on the same network, and scan the QR code.
- If local-network discovery is blocked, retry with `npm run start --workspace @easypark/mobile -- --tunnel`.
- For Android connection issues, confirm the target is visible with `adb devices`; for iOS, confirm Xcode has an installed simulator runtime.

### Expo reports compatibility warnings

Check the workspace without changing dependencies:

```sh
npm exec --workspace @easypark/mobile -- expo install --check
```

Treat warnings as evidence rather than suppressing them. The mobile workspace declares the Expo-selected React and React Native versions directly, and root npm overrides keep peer dependencies on that same runtime. If Expo recommends different versions after an SDK change, align the direct versions and overrides together in a separate reviewed change; do not use `--fix` as part of routine startup troubleshooting.

## Integration seams

### Pending Help/DOCX slice

Keep Help separate from Home's search and fixture modules. The clean integration point is the typed stack in `apps/mobile/src/navigation/`: add a `Help` entry to `RootStackParamList`, register its screen in `AppNavigator`, and navigate to it from an intentional UI entry point. The separately pending Help/DOCX slice should own its document content and parsing or rendering concerns; this milestone should not duplicate them or hide them inside Home.

### Recommended next vertical slice

Add a read-only parking-option detail flow. Pass an option identifier through a typed route, resolve it from the same fictitious fixtures, and present supply-specific guidance with not-found coverage. That exercises navigation and selection end to end while preserving the local-only boundary; live availability and reservation behavior can follow only after backend contracts exist.
