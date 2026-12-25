# Phase 2 — Technical and database foundation

> Historical phase document. This file records the original
> foundation scope and its validation status at the time it was
> written. It is not a current database verification report,
> production-readiness approval, or authorization to deploy.

## Included

- Next.js App Router scaffold. The original phase description
  referred to a minimal Arabic RTL landing page; it does not
  define the current platform localization contract.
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
- `PlayerGameProfile` is intended to associate a user with a
  game profile. Do not treat this description as proof that all
  current community/game consistency rules are enforced.
- The approved Player ID format is numeric and 5–20 digits.
  Verify both application validation and permanent database
  enforcement before treating this requirement as complete.
- `Community` is linked to a game. Enforce community membership and content scoping in server queries as modules are added.
- Verify that `communityId` and `gameSlug` remain consistent
  wherever both are stored or used. Do not assume that this
  invariant is enforced until the database or application
  enforcement has been inspected and demonstrated.
- Review the legacy PUBG membership backfill scope and its
  resulting memberships before final database sign-off. Do not
  assume that a migration is safe merely because it exists.
- `AuditLog.metadata` must be allowlisted and scrubbed before storage.

### Current database sign-off items

The following items require explicit verification before the
database foundation can be declared complete:

- Legacy PUBG membership backfill scope and resulting records.
- Consistency between `communityId` and `gameSlug`.
- Permanent enforcement of the numeric 5–20 digit Player ID rule.

Listing these items does not claim that they are implemented,
tested, or resolved.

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

`prisma migrate deploy` applies migrations and can change the
target database schema. Its mention here is documentation only:
it is not authorization to deploy to Production.

Run it only through an explicitly approved deployment process,
after the migration has been reviewed and the target environment
has been verified. Do not use it as a substitute for reviewing
the migration or validating the target database.

## Original validation status

The statements below record the status reported when this
phase document was written. They are historical and must not
be interpreted as the current status of the repository,
database, CI, or deployment environment.

- JSON configuration files: syntax checked during package creation.
- Prisma schema: not validated by Prisma CLI in this environment.
- npm install, Next.js build, TypeScript, ESLint, and Playwright: not run.
- Neon, Resend, Turnstile, Upstash, and Vercel: not connected.

This document describes a starter foundation. It is not proof
of production readiness, authentication completeness, database
integrity, or a security certification.
