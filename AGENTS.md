# Contributor instructions

- Read [README](README.md), [PRD](PRD.md) and [PLAN](PLAN.md) before editing. Inspect the working tree and preserve unrelated changes. Keep work inside this project.
- Treat proposed defaults as proposals. Record confirmed changes in the PRD and update affected interfaces, tests and open decisions together.
- Work from a planned package and reference its requirement IDs. Check tenant isolation, concurrent availability, stale revisions, idempotency and deposit invariants where relevant.
- Use synthetic bookings, photos and credentials. Never commit secrets, customer documents or production exports. Get authorization before linking tools to accounts or sending project data to external services.
- Run documented checks that exist, report skipped checks and record reproducible evidence in the plan. Update setup and debugging instructions when commands or operations change.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
