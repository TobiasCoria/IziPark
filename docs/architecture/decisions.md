# Architecture Decisions

## ADR-001: Use Expo and React Native for mobile

Decision: build the driver app with Expo/React Native.

Rationale: the MVP needs fast iteration, native maps/navigation integration, and a single TypeScript-oriented mobile codebase.

## ADR-002: Use a TypeScript API

Decision: implement the backend API in TypeScript.

Rationale: shared language and typed contracts reduce drift between mobile, backend, and controlled copilot tools.

## ADR-003: Use PostgreSQL with PostGIS

Decision: store transactional data in PostgreSQL and geospatial data in PostGIS.

Rationale: reservations and payments need ACID semantics, while destination-first search needs reliable geospatial filtering and ranking.

## ADR-004: Share typed contracts

Decision: define API and domain contracts in a shared TypeScript package.

Rationale: the app, API, tests, and copilot tools should agree on state names, payloads, and error boundaries.

## ADR-005: Isolate Mercado Pago behind an adapter

Decision: place Mercado Pago operations and webhook verification behind a backend adapter.

Rationale: payment truth must be auditable, testable, and protected from UI or copilot shortcuts.

## ADR-006: Keep the transactional core deterministic

Decision: availability, pricing, holds, reservations, payments, sessions, and settlements are authored only by backend domain services.

Rationale: concurrent inventory and money movement require reproducible state transitions and clear audit trails.

## ADR-007: Limit AI copilot authority

Decision: the copilot may call controlled tools for search, explanation, and navigation support, but cannot author availability, pricing, reservations, payment truth, or settlement truth.

Rationale: AI output can guide decisions, but deterministic systems must own commitments made to drivers, owners, and EasyPark.

## ADR-008: Start with manual owner settlement

Decision: driver payment goes to IZI/EasyPark first; owner settlement is initially manual.

Rationale: manual settlement reduces initial payment complexity while keeping the ledger auditable for later automation.

## ADR-009: Treat Git as source of truth

Decision: product, architecture, and implementation changes are tracked in Git; Buzz is used for collaboration and execution.

Rationale: Git provides durable review, history, and recovery across agents and environments.

## ADR-010: Add vendor-neutral observability seams

Decision: design structured logging with correlation IDs across API requests, booking holds, Mercado Pago webhook handling, and AI tool calls.

Rationale: audit-safe event metadata should support debugging and operations without storing secrets or payment payloads. Metrics and tracing should enter through adapters so domain logic is not bound to one observability vendor.
