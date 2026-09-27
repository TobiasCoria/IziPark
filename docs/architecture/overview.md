# Architecture Overview

EasyPark separates conversational guidance from transactional authority. The AI copilot helps the driver choose and navigate, while deterministic services own inventory, reservations, payments, and sessions.

## System shape

- Mobile app: Expo/React Native client for search, checkout, reservation status, and active sessions.
- API: TypeScript service exposing typed endpoints for the app and controlled copilot tools.
- Contracts: shared TypeScript types define request, response, and domain event shapes.
- Data: PostgreSQL stores transactional state; PostGIS supports destination-first geospatial queries.
- Payments: Mercado Pago adapter creates payment intents/preferences and verifies webhook events.
- Operations: manual owner settlement is driven from auditable reservation/payment records.

## Deterministic domain boundary

The backend is the only writer for:

- availability and pricing snapshots;
- temporary holds and hold expiry;
- reservation lifecycle;
- Mercado Pago payment state from verified webhooks;
- active parking sessions with location, remaining time, and end time;
- owner settlement records or exports.

The AI copilot may call controlled read/recommendation tools and present options. It cannot create or mutate transactional truth directly.

## State model

- Hold: short-lived claim on one private space and time window.
- Reservation: confirmed booking bound to a driver, private space, time window, and payment.
- Payment: Mercado Pago-backed state updated only through verified adapter operations and webhooks.
- Active session: driver-facing reservation runtime view with location, remaining time, and end time.
- Settlement: EasyPark-to-owner obligation, initially handled manually.

## Topology

The MVP can start as one TypeScript API backed by PostgreSQL/PostGIS. Background jobs handle hold expiry, webhook reconciliation, reminders, and settlement exports. The mobile app and copilot consume the same typed API contracts.

## Major risks

- Race conditions around holds and reservations.
- Payment webhook replay, delay, or mismatch.
- Geospatial ranking quality near dense destinations.
- Confusing private, traditional, and street supply rules.
- Copilot responses implying authority the backend does not grant.
