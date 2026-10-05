# Izipark

Izipark is a destination-first AI parking copilot for drivers looking for reliable parking near where they are going, not just around where they are now.

## MVP

The MVP focuses on three supply types:

- Private homes and garages: in-app availability, temporary hold, reservation, Mercado Pago payment, active session tracking, and later manual owner settlement.
- Traditional parkings: information, navigation, and external payment in v1.
- Street parking: recommendation and navigation only.

Driver payments are collected by IZI/Izipark. Owner settlement starts as a manual operations process.

See [MVP scope](docs/product/mvp.md) and the [architecture overview](docs/architecture/overview.md).

## Development authority

Git is the source of truth for product, architecture, and implementation. Buzz is a collaboration and execution surface, not the canonical record.

## Architecture

The planned foundation uses Expo/React Native for mobile, a TypeScript API, PostgreSQL/PostGIS for transactional and geospatial state, shared typed contracts, and a Mercado Pago adapter. The AI copilot may use controlled tools, but it cannot author availability, pricing, reservations, payment truth, or settlement records.

Key decisions are recorded in [architecture decisions](docs/architecture/decisions.md).

## Mobile development

After installing dependencies with `npm ci`, start the mobile app from the repository root:

```sh
npm run ios --workspace @izipark/mobile
# or
npm run android --workspace @izipark/mobile
```

See the [mobile development guide](docs/mobile/development.md) for prerequisites, milestone boundaries, checks, and troubleshooting.

## Rename boundary

The current package identity is `@izipark/*`, and the authorized repository target is `hito2026/izipark`. Until the separate remote rename is executed, `origin` remains `hito2026/easypark`. Completed ODD records retain historical EasyPark and repository references as factual evidence, and the external `devman-easypark` integration identifier remains unchanged for compatibility until its consumers are migrated separately.

## Local verification

Use Node 22 and npm 10. The scaffold is an npm workspace with API, mobile, and contracts packages.

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```
