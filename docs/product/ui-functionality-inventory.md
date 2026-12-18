# Izipark UI functionality inventory

This is a presentation-only redesign baseline. Navigation routes and actions are defined in `apps/mobile/src/navigation/AppNavigator.tsx` and `types.ts`; this inventory records the user-facing behavior that must remain connected after visual changes.

## Client

| Area                 | Existing capabilities to preserve                                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome and access   | Sign in, create account, continue with email or phone, return to app after auth, and start host setup.                                                                                 |
| Explore map          | Google map, device location, map controls, destination autocomplete and place resolution, nearby parking lookup, result filters, map pins, selection, result drawer, and clear search. |
| Parking details      | Source and availability disclaimers, distance, rating and reviews, favorites, map handoff, report issue, and the existing quote/booking demonstration flow.                            |
| Copilot              | Text and voice input, Gemini-backed answers, app context, parking search handoff, stay information and extension flow, speech output, and host/client context.                         |
| Favorites            | List saved parking options, open details, remove saved items, report issue, and return to Explore.                                                                                     |
| Account              | Profile and vehicle preferences, payment methods, balance/wallet, movements, appearance settings, account actions, sign out, and deletion-request flow.                                |
| Wallet and movements | Display current demo balance, payment context, account movements, and Copilot help entry points.                                                                                       |

## Host

| Area                   | Existing capabilities to preserve                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Host access            | Switch client/host experience when eligible; maintain the existing session and active experience behavior.                |
| Host home and listings | View garage listings and their review states, open setup/edit flows, and launch Copilot.                                  |
| Host setup             | Enter listing details and photos, save through current local/Supabase paths, review validation, and submit for review.    |
| Review and finance     | View publication/review status, demo earnings, destination payment details, and payout actions with existing disclosures. |
| Host account           | Profile and settings, navigate to listings and payouts, support/report issue, and sign out.                               |

## Shared behavior and constraints

- Keep the current React Navigation route names and parameters unless a presentation wrapper leaves them untouched.
- Preserve API requests, Supabase queries/writes, authentication providers, validations, permissions, and map/search integrations.
- Keep demo and unverified-data labels; never imply real availability, confirmed prices, or completed reservations where the existing flow does not provide them.
- Preserve screen-reader labels, roles and selected/disabled states, safe areas, keyboard persistence, reduced-motion handling, and full-bleed map layout.

## Verification checklist

- [ ] TypeScript and lint complete without new errors.
- [ ] Existing unit tests pass or their pre-existing failures are recorded separately.
- [ ] Android app opens to the same authenticated/unauthenticated route as before.
- [ ] Explore map, autocomplete, nearby search, result drawer, and parking details remain reachable.
- [ ] Sign in/sign up and client/host routes remain reachable.
- [ ] Favorites, Copilot, account, wallet, movements, report, and host flows remain reachable.
- [ ] Review primary screens at a narrow Android emulator size and verify no clipped text/actions.

## Visual redesign pass · 2026-11-16

- Reworked the shared palette toward clean warm surfaces in light mode and neutral graphite surfaces in dark mode, keeping Izipark green for actions and selection.
- Increased the shared surface, control, and card shape system so the new treatment applies across client, host, authentication, finance, and detail screens.
- Rebuilt the visible hierarchy on Explore, Copilot, Favorites, and Account without changing route names, form fields, event handlers, API calls, Supabase calls, or validation behavior.
- Explore keeps the full-screen map and its existing search, weather, nearby lookup, map controls, result drawer, and tab actions. The floating search sheet is clearer, larger, and easier to scan.
- Copilot keeps the same voice/text conversation, map handoff, account context, and stay actions; its ready/listening status now uses a light/neutral assistant panel instead of a large green banner.
- Favorites has a dedicated page heading, compact support action, and a purposeful empty state. Account now puts the user profile and balance in a clear full-width hierarchy.
- Fixed the selected bottom-navigation icon contrast: the icon now uses white on the selected green badge.
- No dependency was installed.

### Verification for this pass

- TypeScript: passed using a temporary build-info location outside the protected project cache.
- ESLint and Prettier: passed on the changed UI files.
- Mobile search test suite: 3 passed and 3 failed on existing assertions for old Palermo fixture IDs and English labels; application source is Spanish and its current fixtures use different IDs. No tests were changed.
- Expo Android bundle from `apps/mobile`: HTTP 200, approximately 12.7 MB, compiled from the updated source.
- Emulator visual walkthrough: not completed. The device is not controllable from this session because ADB cannot create/access the Windows `.android` directory; the updated Metro server remains available at port 8082 for reload.

## Validation run · 2026-11-16

- TypeScript check: passed.
- ESLint on redesigned screens and shared components: passed.
- Prettier check on changed UI files: passed.
- Android development bundle from the mobile entry: HTTP 200, 12.7 MB.
- Existing search unit suite: 3 of 6 fail because assertions still expect Palermo fixture IDs and English copy; 3 pass. The suite was not changed as part of this presentation-only task.
- Emulator visual walkthrough: pending. The connected device is attached to an older Metro server on port 8081; the updated mobile server is running on port 8082 and can be selected in the development client.
