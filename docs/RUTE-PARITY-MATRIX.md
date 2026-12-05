# RUTE → RIDE Travel & Rental Parity Matrix

Status: implementation in progress. This document is the acceptance checklist; a successful build alone is not feature parity.

## Source of truth

Repository: `rutetravelindonesia/Rute-travel`

- Passenger and partner app: `artifacts/rute-travel/src/pages`
- Map picker: `artifacts/rute-travel/src/components/MapPicker.tsx`
- Partner GPS guard/sync: `MitraGpsGuard.tsx`, `MitraGpsSync.tsx`
- API: `artifacts/api-server/src/routes/{schedules,carter,rental,chat,admin}.ts`
- Admin navigation: `artifacts/rute-travel/src/pages/admin/admin-layout.tsx`

## Existing RUTE capability inventory

### Jadwal tetap
- Search by origin, destination, and date; intermediate stops/segment pricing.
- Schedule detail, vehicle/driver details, seat map and seat availability.
- Booking with selected seats, pickup/dropoff map coordinates, boarding/alighting city.
- Passenger booking list, partner incoming booking list, offline seat management.
- Payment proof, booking status, cancellation policy, e-ticket.
- Partner trip progress, pickup/dropoff confirmation, live driver location.
- Ratings and passenger rating summary.

Source API routes in `schedules.ts`: POST/GET schedules, mine, search, detail, trip-detail; schedule booking; bookings mine/incoming/detail/ticket; offline seats; schedule delete; trip progress; pickup/dropoff confirmations; cancellation; ratings; payment proof; driver location.

### Carter
- Partner availability/settings by date.
- Search and provider detail.
- Booking, payment proof, e-ticket, passenger/partner booking views.
- Pickup/dropoff confirmation, trip progress, live driver location, cancellation, rating.

Source API routes in `carter.ts`: settings create/read/delete-date; search; provider detail; booking; booking mine/incoming/detail/ticket; pickup/dropoff confirmations; cancellation; payment proof; driver location; trip progress; rating.

### Rental
- Provider offer create/edit/activate/deactivate/delete and own-offer management.
- Search/detail and date/time availability.
- Car/motorcycle, self-drive/with-driver, pricing, deposit, operating hours, office pickup or map pickup/dropoff.
- Booking, payment proof, e-ticket, provider incoming bookings, progress, cancellation, rating.

Source API routes in `rental.ts`: offer CRUD/toggle/mine; search/detail; booking; booking mine/incoming/detail/ticket; payment proof; cancellation; progress; rating.

### Shared capabilities
- Chat threads and messages.
- Push notifications and in-app notifications.
- Vehicle profiles and verification.
- City/region and fare management.
- Maps and partner GPS synchronization.

### RUTE Admin modules
- Dashboard, users, partner verification, schedules, regular bookings, carter, rental.
- Payment verification, vehicles, ratings, financial reports.
- Cities/routes/regions, fare settings, announcements, activity logs, live location map.
- Admin booking/schedule detail, moderation, confirmation/rejection/cancellation and deletion controls.

Source admin API: `admin.ts`; source admin UI pages: `artifacts/rute-travel/src/pages/admin/admin-*.tsx`.

## RIDE branch implementation known at audit

Branch: `feat/rute-travel-integration` (PR #2, draft).

Existing RIDE API in `artifacts/api-server/src/routes/travel.ts` currently exposes:
- Catalog/listings, provider listing CRUD subset.
- User booking/history and provider booking inbox/status.
- Admin overview/listing moderation/booking moderation.
- Ticket lookup, pending cancellation, payment instructions/proof, admin payment verification.

This is a subset of RUTE. It does **not** yet establish parity for the source APIs above. Existing `TravelHub.tsx` and admin `Travel.tsx` are also substantially smaller than the RUTE screens.

## Required parity work

- [ ] Reconcile all source database entities and state transitions with RIDE-native user/provider/admin identities.
- [ ] Jadwal tetap end-to-end, including seat overlap by route segment, waypoints and fare calculation.
- [ ] Map picker with persisted pickup/dropoff labels, details, latitude and longitude.
- [ ] Partner GPS permission/guard/sync and passenger/admin live map views.
- [ ] Full carter availability, discovery, booking, payment, trip and ticket lifecycle.
- [ ] Full rental offer, availability/overlap, deposit, documents, pickup/dropoff and lifecycle.
- [ ] Chat threads/messages and notification/push integration for all booking types.
- [ ] Vehicle profile and provider verification workflows.
- [ ] RIDE Admin ↔ RUTE Admin in-panel navigation, with one authenticated admin session and correct authorization.
- [ ] All RUTE Admin modules implemented as RIDE-native admin pages and APIs.
- [ ] Migration-safe database schema and indexes; no destructive changes to existing RIDE tables.
- [ ] Automated API tests and isolated-database end-to-end tests for passenger, provider and admin flows.
- [ ] Regression checks for existing RIDE services.
- [ ] Manual acceptance against the RUTE screens and workflows.

## Acceptance gate

Do not mark 100% complete until every checkbox above is implemented and tested. Do not merge or deploy to production Railway without explicit user approval. RUTE production users and data are not migrated; new RIDE registrations are expected as previously agreed.
