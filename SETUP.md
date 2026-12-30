# Setup

## Local development

Use a working Docker daemon with Compose and Node.js 24. The optional HTTPS rehearsal also uses the OpenSSL command line. Run these commands inside `car-rental-saas/`.

```sh
npm ci
npm run setup
npm run dev
```

Setup creates a private, gitignored `.env` with random database and session credentials if the file is absent. It starts PostgreSQL 17 on loopback port 55432, waits for the database, then applies [numbered migrations](db/001.sql). Repeating setup reuses the credentials and data. Use `npm run migrate` for subsequent schema changes. Add new SQL files to the ordered list in [the migrator](lib/db.ts). Existing migrations have checksums.

Open [127.0.0.1:3300](http://127.0.0.1:3300). The public home and [sample agency](http://127.0.0.1:3300/agences/exemple) work without a session. Set `LOCAL_DEMO=false` and restart to disable demo creation. Visitors can still explore the sample planning, register at `/inscription` and sign in at `/login`. A signed-out visitor to `/app` sees the account screen. Owners manage one optional agency site at `/app/vitrine`. Run `npm run migrate` on existing installations before using it. Sign out to end an existing session. Invitations are manual links valid for 48 hours. The app binds to the local machine.

## Verify the built application

Stop the development server before building. Keep PostgreSQL running.

```sh
npm run verify
npm start
```

The verification command runs `npm run check`, `npm run browser`, `npm run rehearse` and `npm run restore-check` in sequence. The first step includes lint, TypeScript, Vitest and an optimized build. Browser tests serve that build on loopback port 3310 and create separate test data. Playwright uses `/usr/bin/chromium` where available. Otherwise install its browser with `npx playwright install chromium`. Only run tests against a local development database where creating test schemas is allowed. Stop the local database with `docker compose stop database`.

For a repeatable local load sample, `npm run profile` compares the full agency history, desk reads, history search, four simultaneous reads and unchanged refreshes using temporary synthetic records. See [testing](TESTING.md).

## Local HTTPS rehearsal

Use `npm run rehearse` after building to run [the rehearsal](scripts/rehearse.ts) independently. It serves the optimized app on local port 3320 with a temporary certificate, a dedicated synthetic schema, fresh session secret and demo access disabled. Only the test client trusts this certificate. The rehearsal verifies an owner session, a guided four-angle pickup, private preview access, trip revocation and sign-out. It removes its temporary schema on completion and leaves the normal desk on port 3300 unchanged. This does not create a hosted site or enable physical phone access.

## Local data and recovery

- Keep Docker Compose running from this project. The upgrade path is `npm run migrate` followed by a fresh build. Wait for migration completion before using the desk. Migration 019 adds private fleet images to existing agencies without modifying their vehicles. Schema 008 rebuilds the occupancy index and preserves existing booking windows.
- `npm run backup` writes a PostgreSQL custom archive to the ignored `backups/` directory with owner-only file permissions. It dumps the local Compose database including photos, sessions, staff and all demo agencies. Treat the archive as sensitive and keep it outside version control. A JSON export omits binary photos and cannot restore the service.
- `npm run restore-check` creates two temporary databases on the local Compose server. It seeds two synthetic agencies, records a fleet photo, its thumbnail and a return with an inspection photo, takes a dump, restores it into the second database and verifies records, preview bytes and tenant isolation. It removes its test databases and temporary archive. The running rental database stays untouched. See [the recovery script](scripts/recovery.ts).
- For a real recovery, restore a selected archive to a separate empty database. Reconcile bookings, movements, image access and recovery time before switching traffic. Invalidate old sessions, grants, invites and recovery codes before reopening. Reconcile password changes since the backup. A hosting provider, backup retention, encryption at rest and recovery targets still need decisions.

## Configuration

| Setting | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Local Compose database password |
| `LOCAL_DEMO` | Enables demo creation for the local configuration |
| `DATABASE_URL` | Dedicated database connection |
| `APP_BASE_URL` | Origin for sessions, browser routes and share links |
| `SESSION_SECRET` | Runtime secret supplied outside version control |
| `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_BUCKET` | Planned private media destination |
| `OBJECT_STORAGE_ACCESS_KEY`, `OBJECT_STORAGE_SECRET_KEY` | Planned scoped credentials |

Keep email, payments and notification providers disabled in local development unless explicitly using a sandbox. Configure staging and production with distinct identities and buckets. Approve migration and backup procedures before applying production changes.
