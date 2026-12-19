# Phase 2 — Technical and database foundation

## Included

- Next.js App Router scaffold with a minimal Arabic RTL landing page.
- TypeScript, ESLint, and Next.js configuration.
- Prisma client singleton for development hot reload.
- Initial PostgreSQL schema for users, email OTP records, sessions, games, communities, player game profiles, staff access, attendance, tasks, and audit events.
- `.env.example` with placeholders only and `.gitignore` protection for real environment files.

## Security boundaries — not production-ready yet

### Authentication is not implemented

The schema is storage only. It does not implement OTP delivery or verification, session issuance, cookie handling, logout, CSRF defenses, or rate limiting.

Before enabling authentication:
- Normalize email addresses consistently in application code.
- Generate OTPs using a cryptographically secure random source.
- Store only a keyed hash or appropriately protected hash; never store the raw code.
- Enforce the 10-minute expiry, attempt limits, request throttles, one-time consumption, and replay prevention in a transaction.
- Avoid account enumeration in public responses.
- Generate high-entropy session tokens and store only their hashes.
- Use secure, HttpOnly, SameSite cookies; revoke sessions on logout and account suspension.
- Add abuse controls and tests before exposing endpoints.

### Authorization is not implemented

Role and permission tables are a data model, not an authorization engine. Every protected server action and route must check permissions on the server. Deny by default; hidden UI controls are not authorization. Owner protection, role assignment rules, financial view/approve/execute separation, and permission override precedence must be implemented and tested before staff access is enabled.

### Audit log limitations

`AuditLog` is an application-level event table, not inherently immutable. Production hardening requires restricted database privileges, append-only write paths, tamper-evident chaining or external archival, alerting, retention rules, and independent backups. Never log OTPs, session tokens, passwords, payment secrets, or unnecessary personal data.

### Staff records

Attendance and task records are operational evidence for review. They must not trigger automatic salary deductions. Complaints, alerts, or missing records require documented review, an opportunity for the employee to respond, and compliance with the applicable local law.

### Data model notes

- `User.email` is unique; normalize it in application code before writes.
- `EmailOtp.codeHash` must never contain a raw OTP.
- `Session.tokenHash` must never contain a raw session token.
- `PlayerGameProfile` enforces one profile per user/game and unique game player IDs within a game. Confirm each game's identifier rules before enabling it.
- `Community` is linked to a game. Enforce community membership and content scoping in server queries as modules are added.
- `AuditLog.metadata` must be allowlisted and scrubbed before storage.

## Environment setup

Copy `.env.example` to `.env.local` for local development and place a valid Neon PostgreSQL connection string in `DATABASE_URL`. Never commit `.env.local`.

## Commands

```bash
npm install
npx prisma validate
npm run prisma:generate
```

Do not run a production schema push. Once the schema is reviewed and a database is configured, create a reviewed migration in development:

```bash
npx prisma migrate dev --name foundation
```

Deploy reviewed migrations using `prisma migrate deploy` in the deployment pipeline.

## Validation status

- JSON configuration files: syntax checked during package creation.
- Prisma schema: not validated by Prisma CLI in this environment.
- npm install, Next.js build, TypeScript, ESLint, and Playwright: not run.
- Neon, Resend, Turnstile, Upstash, and Vercel: not connected.

This is a starter foundation, not production-ready authentication or a security certification.
