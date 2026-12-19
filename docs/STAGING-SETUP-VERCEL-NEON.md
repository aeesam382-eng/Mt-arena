# MT ARENA — Vercel + Neon staging setup

## Scope and safety

This package prepares configuration only. It does not create accounts, connect providers, deploy the site, create a database, or run migrations. The current repository is still a UI/foundation project: authentication, sessions, server-side RBAC, and protected admin operations must be implemented and tested before any public launch.

Use a dedicated Neon **staging** project/database. Never point Preview deployments at a production database. Keep Vercel Preview deployments protected with Vercel Authentication/Standard Deployment Protection. Do not expose an unauthenticated admin preview to the public.

## Required accounts you create

1. **GitHub** — keep the existing `aeesam382-eng/Mt-arena` repository. Ensure your GitHub account can upload files and run Actions.
2. **Vercel** — create/sign in to your own account at https://vercel.com/signup. Connect GitHub and import `aeesam382-eng/Mt-arena` as a project. Framework should be Next.js; root directory `./`; production branch `main`. Do not add a production database URL yet.
3. **Neon** — create/sign in at https://console.neon.tech/signup. Create a separate project named `mt-arena-staging`, choose a region close to the Vercel Function region (Frankfurt is a reasonable starting point for a Netherlands-based owner; verify available regions and actual latency). Create/keep a staging database and a dedicated role/password for this app.

No Resend, Turnstile, Upstash, payment, ad, or streaming account is required for this infrastructure-only step. Those integrations come later when their features are implemented.

## Database connection values

In Neon, open the staging project and use **Connect**. Obtain both connection strings:

- Pooled connection: hostname includes `-pooler`; use as `DATABASE_URL` for application/runtime connections.
- Direct connection: hostname does not include `-pooler`; use as `DIRECT_URL` for Prisma migrations and administrative CLI commands.

The `prisma/schema.prisma` in this package configures `url = env("DATABASE_URL")` and `directUrl = env("DIRECT_URL")`. Keep SSL enabled (`sslmode=require`). Never paste either URL into chat, GitHub issues, screenshots, or source code.

## Mobile upload order (important)

The generated lockfile cannot be safely hand-written. The GitHub workflow in this package generates it using npm on a GitHub-hosted runner, then checks that `npm ci` can consume it. Follow this exact order so CI is not switched to `npm ci` before the lockfile exists.

1. Download and unzip this package on your phone.
2. Open GitHub in your browser and sign in. Go to `aeesam382-eng/Mt-arena` → branch `main`.
3. Upload **all package files EXCEPT** `.github/workflows/ci.yml` first. Preserve the folder paths exactly. This includes `.env.example`, `prisma/schema.prisma`, `docs/STAGING-SETUP-VERCEL-NEON.md`, and `.github/workflows/lockfile-bootstrap.yml`.
4. Commit those files to `main` with a message such as `Add staging configuration and lockfile bootstrap`.
5. In the repository, open **Actions** → **Bootstrap npm lockfile** → **Run workflow** → branch `main` → **Run workflow**.
6. Wait for the run to finish successfully. Open that run, scroll to **Artifacts**, and download `mt-arena-package-lock`. Unzip it on your phone; it contains `package-lock.json`.
7. In GitHub, upload that `package-lock.json` to the repository root (same level as `package.json`) and commit it with message `Add npm lockfile`.
8. Only after step 7, upload/replace `.github/workflows/ci.yml` from this package, preserving that exact path. Commit it with message `Use npm ci in CI`.
9. Open **Actions** and confirm the new CI run succeeds. Do not proceed to Vercel deployment if it fails.

If the workflow does not appear under Actions, confirm that `lockfile-bootstrap.yml` was uploaded to `.github/workflows/` on `main`, and that GitHub Actions are enabled for the repository.

## Create the Vercel project

1. In Vercel, choose **Add New → Project** and import `aeesam382-eng/Mt-arena`.
2. Confirm Framework Preset is Next.js, Root Directory is `./`, and Node.js is 20.x.
3. Set the Production Branch to `main`.
4. Enable Standard Deployment Protection / Vercel Authentication for Preview deployments. Keep production domain unassigned or otherwise unavailable to the public until launch approval.
5. For this stage, use only a Preview deployment from a separate branch after lockfile CI is green. Do not intentionally deploy `main` to a public production domain.
6. In Settings → Functions, select a region close to the Neon project region. Redeploy after changing it.

Vercel creates Preview deployments from non-production branches. Configure environment variables for **Preview only**; do not copy them into Production.

## Add environment variables in Vercel

In Project → Settings → Environment Variables, add these two entries and select **Preview** only:

- `DATABASE_URL` = Neon pooled staging connection string (`-pooler` hostname).
- `DIRECT_URL` = Neon direct staging connection string (no `-pooler` hostname).

Choose Secret/sensitive visibility where offered. Save, then redeploy the Preview deployment so it receives the values. Do not set `NEXT_PUBLIC_` on either variable; they are server-only secrets.

The repository `.env.example` contains placeholders only. For local work, copy it to `.env.local` and replace placeholders locally. `.env.local` is ignored by Git.

## Database status — do not migrate yet

This repository currently has a Prisma schema but no `prisma/migrations/` history. Do not run `prisma db push`, `prisma migrate deploy`, or any destructive database command as part of this setup. The first reviewed migration baseline must be created in a later database implementation step, then applied to the empty staging database and tested. Keep staging data disposable and do not import real member data.

## Never share these with ChatGPT or anyone in chat

- Neon database URLs, passwords, role credentials, or database dumps containing real data.
- Vercel access tokens, GitHub Personal Access Tokens, OAuth refresh/access tokens, session cookies, recovery codes, or 2FA codes.
- Email provider API keys, Turnstile secret keys, Redis/Upstash tokens, payment processor secrets, private keys, signing/encryption keys, or `.env` / `.env.local` files.
- Any real member personal data, private email lists, phone numbers, identity documents, or production logs containing secrets.

Safe to share when needed: public repository paths, non-secret error messages, CI run URLs, screenshots with all secrets/URLs/account identifiers masked, and variable **names** such as `DATABASE_URL` (never their values).

If a secret is accidentally exposed, revoke/rotate it immediately in the provider dashboard, then update the relevant environment variable and redeploy. Deleting the chat message or Git commit alone is not sufficient because the credential may remain in history or logs.

## Acceptance checklist

- [ ] Lockfile bootstrap workflow succeeded.
- [ ] `package-lock.json` committed at repository root.
- [ ] CI uses `npm ci` and passes all checks.
- [ ] Dedicated Neon staging database exists; no production database is connected.
- [ ] Vercel project is linked to the intended GitHub repository.
- [ ] Preview protection is enabled.
- [ ] `DATABASE_URL` and `DIRECT_URL` exist in Vercel Preview only.
- [ ] No migration or public launch has been performed.
