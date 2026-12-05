# Native RIDE Travel & Rental

Status: active development on an isolated branch. Not deployed to Railway.

## Product scope
- RIDE Travel: Jadwal Tetap and Carter.
- RIDE Rental: Rental Mobil and Rental Motor, with Lepas Kunci or Dengan Driver.
- Reuse RIDE user/mitra sessions and accounts; no separate RUTE account system.
- RIDE Admin manages Travel/Rental from its own navigation and page.
- Preserve the current RIDE production deployment and all existing services.

## Implemented in this branch
- New native Travel/Rental listing and booking tables, created additively by the existing database bootstrap.
- New API namespace: `/api/travel`.
- Catalog listing by Jadwal Tetap, Carter, and Rental.
- Mitra can publish listings and view/toggle their own listings.
- Pengguna can request bookings, choose QRIS/transfer/e-wallet, upload payment proof, view booking history, cancel pending requests, and receive a unique booking/ticket reference.
- Mitra can accept or reject incoming bookings.
- Schedule/charter passenger capacity checks, rental date-overlap checks, and hiding schedules whose departure time has passed.
- RIDE user dashboard Travel/Rental service tiles activated and routed to `/travel`.
- Mitra dashboard entry to the Travel/Rental area.
- RIDE Admin navigation, overview, booking moderation, payment-proof verification, and listing activation controls.

## Important outstanding work before production
- Payment flow and payment reconciliation are not yet integrated.
- A booking reference and authenticated ticket lookup endpoint exist; a full ticket screen/QR validation is not yet implemented. Booking detail screens, chat, and Travel-specific push notifications are not yet implemented.
- Rental vehicle availability needs additional operational controls (vehicle identity, documents, maintenance/blackout dates).
- Schedule recurrence, route stops/waypoints, cancellation/refund policy, and provider verification workflow need completion.
- Admin reporting and audit trail need expansion.
- Complete frontend/API build and typecheck plus functional regression tests must pass.
- Configure and verify any external payment, map, messaging, and notification credentials if required.

## Safety
- Do not merge or deploy until outstanding work is completed and tests pass.
- Database changes are additive and isolated to `travel_listings` and `travel_bookings`; no RIDE tables are renamed or dropped.
- Existing RIDE Railway service and production database have not been changed by this branch.
