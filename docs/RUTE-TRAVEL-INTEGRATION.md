# RUTE → RIDE Travel integration plan

Status: implementation planning on an isolated branch. This document does not change production behavior.

## Product scope agreed
- RIDE Travel contains Rute and Rental.
- Rute contains Jadwal Tetap and Carter.
- Rental contains Rental Mobil and Rental Motor, each with Lepas Kunci or Dengan Driver.
- Preserve the RUTE user/partner workflows and the RUTE admin capabilities.
- Admin RIDE provides an entry point to the separate RUTE admin panel.
- Existing RUTE users and partners may register again; no legacy account migration is required.
- Existing RIDE production behavior and data must remain unchanged.

## Repository findings
- RUTE frontend: `artifacts/rute-travel`.
- RUTE API: `artifacts/api-server`, with auth, schedules, carter, kendaraan, rental, chat, push, users, admin, notifications, kota, and storage routes.
- RUTE database schema: `lib/db/src/schema`, including users, sessions, schedules, carter, kendaraan, rental, bookings, chat, ratings, OTP, and admin-related tables.
- RIDE already builds its user app at `/`, its admin app at `/admin/`, and serves both from one API service.
- Both repositories use the same pnpm workspace package names (for example `@workspace/api-server`, `@workspace/db`, and `@workspace/api-client-react`). Their database schemas and authentication models differ. A direct folder copy would create package collisions and can break RIDE authentication or data.
- RUTE frontend currently uses its own `rute_token` / `rute_user` local storage keys and role model (`penumpang` / `driver`). RIDE uses its own session/auth contract and role model (`pengguna` / `mitra`).

## Safe integration approach
1. Keep the RIDE app, API, auth, and current database contract intact.
2. Mount the RUTE Travel frontend under a dedicated path (planned: `/travel/`) and keep the RUTE admin UI under `/travel/admin/`.
3. Namespace RUTE API endpoints (planned: `/api/rute/*`) and RUTE-specific database tables so they cannot collide with RIDE tables or routes.
4. Add a controlled entry from the RIDE dashboard into Travel and an authenticated Admin RIDE entry into the RUTE admin panel.
5. Provide new user and partner registration in the RUTE flow; do not attempt to migrate old accounts.
6. Port all required runtime dependencies, storage, upload, OTP/WhatsApp, payment, push, chat, maps, and scheduled-job configuration before enabling the service.
7. Build and test the isolated RUTE surface and API first. Verify existing RIDE login, user dashboard, partner dashboard, admin, and existing service flows remain unchanged.
8. Only after review and explicit deployment approval, deploy. Never run schema migrations against the live RIDE database without a verified backup and reviewed migration.

## Blocking technical checks before functional port
- Confirm the intended production database/provider and the required RUTE environment variables and integrations (OTP/WhatsApp, payments, storage, push, maps).
- Inspect and port the complete RUTE DB schema and generated API contracts into a collision-free namespace.
- Verify all RUTE frontend routes, admin routes, and API paths against the final mount paths.
- Confirm admin bootstrap/credentials can be securely initialized in the new environment.

## Safety boundary
This branch is not deployed. No RIDE production files, live database, Railway configuration, or existing user records have been changed by this planning commit.
