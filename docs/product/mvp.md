# MVP Scope

EasyPark's MVP is a destination-first parking copilot. The driver enters a destination, receives ranked options, and can navigate to the selected option.

## Actors

- Driver: searches near a destination, reserves eligible private supply, pays in-app where supported, and tracks an active parking session.
- Private owner: offers a home space or garage with availability and pricing managed by EasyPark-controlled systems.
- EasyPark operations: validates supply, monitors payments, and performs initial manual owner settlement.
- Traditional parking operator: remains outside the in-app transaction flow for v1.

## Supply capabilities

| Supply type | Discovery | Hold | Reservation | Payment | Session |
| --- | --- | --- | --- | --- | --- |
| Private home or garage | In app | In app | In app | Mercado Pago | In app |
| Traditional parking | Info and navigation | Excluded | Excluded | External | Excluded |
| Street parking | Recommendation and navigation | Excluded | Excluded | External/public rules | Excluded |

## Core flow for private spaces

1. Driver searches by destination and receives eligible nearby private spaces.
2. The system creates a temporary hold before checkout so inventory is not double-booked.
3. The driver confirms the reservation and pays through Mercado Pago.
4. Mercado Pago webhooks update payment truth through the backend adapter.
5. A paid reservation starts or exposes an active session with location, remaining time, and end time.
6. EasyPark manually settles the owner outside the MVP application workflow.

## Explicit exclusions

- No automated owner settlement in v1.
- No in-app payment for traditional parkings in v1.
- No street-space reservation or enforcement integration in v1.
- No AI-authored pricing, availability, reservation, payment, or settlement truth.

## Delivery slices

1. Repository and product foundation.
2. Typed contracts and deterministic booking/payment state model.
3. Destination search and private-space checkout.
4. Active session view and operational settlement export.
5. Traditional parking and street recommendation expansion.
