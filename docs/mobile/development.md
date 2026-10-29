# Run the mobile Home milestone

The Expo mobile workspace provides a local, read-only search, results, and detail experience for iOS and Android. Use this guide to launch it, understand its data boundary, and choose the next integration point.

## Quick path

### Prerequisites

- Node.js 22 and npm 10.
- Dependencies installed from the repository root with `npm ci`.
- For iOS: macOS, Xcode, and an installed iOS Simulator runtime.
- For Android: Android Studio, JDK 17 or later, Android SDK, and a running emulator or connected device.

### Start iOS or Android

For the first Android run, or after changing native dependencies, build and install the development app:

```sh
npm run ios --workspace @izipark/mobile
# or
npm run android --workspace @izipark/mobile
```

For daily JavaScript/TypeScript work, start Metro in development-client mode:

```sh
npm run start --workspace @izipark/mobile -- --dev-client
```

Open the installed Izipark development build in the emulator. MapLibre uses native code and does not run in Expo Go. The Android build requires JDK 17+ and a configured Android SDK. These commands do not prove that a simulator or device rendered the app.

## What this milestone does

The current `Base + Inicio` milestone:

- starts in a typed React Navigation native stack with a safe-area-aware Home screen;
- searches a fixed set of suggested Rosario destinations;
- normalizes text and ranks matching options deterministically;
- displays an illustrative map centered on the selected destination and its fictitious private demo markers using MapLibre and OpenStreetMap raster tiles; and
- distinguishes private demo supply from traditional and street guidance.
- shows honest read-only and empty states without exposing checkout actions.
- lets a visitor explore before signing in, and offers Supabase phone OTP for account creation/sign-in when project credentials are configured;
- offers account creation and sign-in by phone OTP or by email and password; phone sign-up asks the user to set a password, and email verification/recovery codes are captured locally by Mailpit;
- lets a signed-in user link and verify an email, save profile details, and register vehicles with plate, make, model, and one habitual vehicle under Supabase Row Level Security;
- restores an authenticated Supabase session between app launches using encrypted local session storage.

## Data boundary and non-goals

The Rosario destination names and short Plus Codes were supplied for this demo; the app resolves the codes to approximate cell-center coordinates using Rosario as the reference area. Nearby parking-option coordinates, addresses, distances, supply details, and availability language are fictitious fixtures bundled in the mobile package. Destination and parking records are not fetched from a backend or inferred from the device. The parking options are not suitable for a real parking decision.

The map requests tiles from OpenStreetMap's public tile server. Attribution is shown below the map. The public tile service has usage requirements, best-effort availability, and no production SLA; assess a dedicated tile provider before a public beta. Do not prefetch tiles or add offline downloads from this service.

This milestone intentionally excludes:

- backend or remote AI calls;
- production identity onboarding and account recovery policies, vehicle verification and reservation/plate-overlap rules, analytics, and notifications;
- device geolocation, live availability, and production pricing;
- holds, reservations, checkout, payments, receipts, and active sessions; and
- Expo Web support and real SMS/email delivery.

## Supabase local-auth development setup

For local development, run the Supabase stack with Docker Desktop instead of creating a hosted project. Start Docker Desktop, then from the repository root run `npm run supabase:start`. The first run downloads the local service images. Use `npm run supabase:status` to get the local API URL and publishable key, and `npm run supabase:stop` when finished. The local config maps the fictional test phone `+12025550100` to fixed code `123456`. Supabase Auth requires an SMS provider to be configured even for test numbers, so this local config enables Twilio with dummy credentials; the mapped test number bypasses SMS delivery. The dummy values cannot send messages and must never be replaced with production credentials in this file. Remove the test mapping and dummy provider settings before connecting a hosted or production environment. For the Android emulator, use `http://10.0.2.2:54321` as the API URL so the emulator reaches the host machine.

The mobile app's authentication stays unavailable until `apps/mobile/.env` contains the local API URL, publishable key, and test phone. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and replace the placeholder key with the local publishable key reported by `npm run supabase:status`. The development app rejects every phone number except that allowlisted test number. The `.env` file is ignored by Git.

Local email confirmation and password-recovery messages are captured by Mailpit at `http://127.0.0.1:54324`; they are not sent externally. The app asks for the six-digit code from the message. After changing `supabase/config.toml`, restart the local stack with `npm run supabase:stop` and `npm run supabase:start`. Apply the profile and vehicle tables and their Row Level Security policies with `npx supabase migration up --local`; do not use `db reset` for this update, because reset recreates the local database. Email confirmation is enabled in this local config; configure a production SMTP provider and review templates/limits before using hosted auth.

For a hosted project, add a fixed test phone number and OTP in **Authentication → Sign In / Providers → Phone → Test Phone Numbers and OTPs**. Supabase does not send SMS for a matching test phone number. Hosted phone auth still requires an SMS provider to be configured, so use only a provider's test credentials during development; a non-test phone may reach that provider. Do not enable live credentials or use a real phone number until SMS costs and privacy terms have been reviewed.

The session tokens are encrypted before being stored in AsyncStorage; the encryption key is held in Expo SecureStore. The API currently has no authenticated business endpoints, so protect any future account or transaction endpoints by validating Supabase access tokens on the Fastify server.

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
- Run the Android build command after setting JDK 17+ and Android SDK variables in the current terminal.
- Run the development-client start command for normal JS/TS iteration and open the Izipark development build, not Expo Go.
- If local-network discovery is blocked, retry with `npm run start --workspace @izipark/mobile -- --tunnel`.
- For Android connection issues, confirm the target is visible with `adb devices`; for iOS, confirm Xcode has an installed simulator runtime.

### Expo reports compatibility warnings

Check the workspace without changing dependencies:

```sh
npm exec --workspace @izipark/mobile -- expo install --check
```

Treat warnings as evidence rather than suppressing them. The mobile workspace declares the Expo-selected React and React Native versions directly, and root npm overrides keep peer dependencies on that same runtime. If Expo recommends different versions after an SDK change, align the direct versions and overrides together in a separate reviewed change; do not use `--fix` as part of routine startup troubleshooting.

## Integration seams

### Local API: simulated parking quote

The API exposes an illustrative quote for the fictitious Río Mío private-space fixture. It requires a valid Supabase session; saved vehicles are checked through the caller's Row Level Security token. The Catamarca OpenStreetMap record remains informational and cannot be quoted/reserved in-app. Availability for Río Mío returns `unverified` because owner-confirmed capacity and a real schedule are not configured; a price quote is not confirmation of a place.

To run the local API from the repository root:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
# Set SUPABASE_PUBLISHABLE_KEY to the local key reported by `npm run supabase:status`.
npm run build --workspace @izipark/api
npm run start --workspace @izipark/api
```

For the Android emulator, `SUPABASE_URL` in `apps/api/.env` should use `http://127.0.0.1:54321`; the mobile app reaches the API through `EXPO_PUBLIC_IZIPARK_API_URL=http://10.0.2.2:3000` in `apps/mobile/.env`. Restart Metro after changing Expo environment variables. Apply the vehicles migration locally before quoting with a saved vehicle; the third-party option still requires a signed-in account. This slice does not create a hold, booking, or payment and does not establish availability.

### Pending Help/DOCX slice

Keep Help separate from Home's search and fixture modules. The clean integration point is the typed stack in `apps/mobile/src/navigation/`: add a `Help` entry to `RootStackParamList`, register its screen in `AppNavigator`, and navigate to it from an intentional UI entry point. The separately pending Help/DOCX slice should own its document content and parsing or rendering concerns; this milestone should not duplicate them or hide them inside Home.

### Recommended next vertical slice

Replace fictitious parking markers with owner- or operator-confirmed supply records before beta use. Each record needs an exact location, source/verification, and an explicit availability state with a freshness rule. Live availability, holds, and reservations should follow only after backend contracts exist. The map uses MapLibre with OpenStreetMap raster tiles; it is for visual orientation only and does not validate the fixture coordinates.
