# MT ARENA

**PLAY • COMPETE • EARN**

MT ARENA is a global, mobile-first gaming community and creator-economy platform for players, tournaments, creators, map designers, community content, digital cosmetics, merchants, advertisers, and sponsors.

> **Project status:** Foundation in progress. A feature is not considered implemented until its code is complete, reviewed, and tested.

## Product vision

Build one extensible platform for multiple game communities. The initial focus is PUBG Mobile, with an architecture intended to support Free Fire, Roblox, Call of Duty, and other communities as they are approved and enabled. MT ARENA must not be permanently tied to one game.

### Product principles

- One account and identity: **MT ID**, with a separate game profile and game identifier for each supported game.
- Separate game/community data where appropriate: profiles, points, tasks, tournaments, and content.
- Five supported languages: English (default at launch, LTR), Arabic (RTL), Hindi (LTR), Portuguese (LTR), and German (LTR).
- Mobile first for Android, iPhone, and iPad, with desktop support.
- Useful, voluntary engagement; no forced ad views or artificial engagement.
- Fair competition: cosmetic purchases and platform XP must not create gameplay advantages.
- Phased activation: sections can be planned or built but remain in preview or disabled until ready.
- Never describe a feature as complete until repository evidence and tests support that claim.

## Brand and design direction

- Name: **MT ARENA**
- Tagline: **PLAY • COMPETE • EARN**
- Deep navy/black: `#0B0F1A`
- Gold: `#FACC15`
- Electric purple accent: `#8B5CF6`
- Off-white: `#F8FAFC`
- Logo direction: an original geometric **M** integrated with a gaming-controller silhouette. Avoid imitating another company's controller or trade dress.
- Premium, uncluttered interface; gold is primary and purple is a limited accent.
- English is the default launch language (LTR); Arabic uses RTL; Hindi, Portuguese, and German use LTR.

## Main product areas

The following is planned scope, not a claim that these modules already exist.

### Member identity
- MT ID, member profile, avatar, cover, XP, level, achievements, tournament history, posts, clips, favorites, and privacy settings.
- Separate player/game profiles and game IDs.
- Cosmetic profile store: frames, covers, badges, titles, and name cards. Cosmetics cannot affect competitive outcomes.

### Home and community
- MT HOME with configurable sections and featured content.
- MT SOCIAL FEED, discussions, polls, quizzes, rankings, seasons, and daily challenges.
- MT STUDIO for articles, images, galleries, and short videos, with drafts, preview, moderation, and performance reporting.
- MT CLIPS, MT DISCOVER, teams/clans, and community resources.

### Creators and live content
- Creator Hub and Map Creators profiles.
- Paid creator promotion with review, pricing, placement, and reporting.
- MT OFFICIAL CHANNELS for owner-managed official links, separate from paid third-party creator promotion.
- MT LIVE and VIP creator features are later-phase scope. Avoid expensive central video relays or automatic cloud recording until demand and economics justify them.

### Tasks, points, and rewards
- Daily tasks distributed throughout the week.
- Redemption requests are available on Wednesday only, subject to eligibility, review, and published rules.
- Referral rule specified: invite five qualifying friends for a one-time 100-point award to the main wallet; additional invites do not repeat this reward.
- Keep the main points wallet separate from any redemption/exchange ledger.
- Anti-abuse checks, transparent eligibility rules, and auditable reward transactions.
- Do not promise cash value or external convertibility for points unless a separately reviewed program explicitly supports it.

### Tournaments
- Tournament discovery, registration, eligibility, schedules, results, moderation, and organizer tools.
- Keep tournaments disabled for a game or region until permissions, rules, prize handling, and operational requirements are reviewed.

### Commerce and revenue
- MT MARKET for merchant listings, offers, orders, and commissions.
- MT ADS for advertiser accounts, campaigns, placements, region targeting, budgets, and reporting.
- MT SPONSORS for sponsorship packages, events, and campaign reporting.
- VIP features and MT STYLE STORE for cosmetic items.
- Separate platform revenue from third-party creator and external-channel revenue.

## Owner administration and staff controls

- Owner-controlled settings, feature flags, region/language settings, section visibility, moderation, and dashboards.
- Role-based access control (RBAC), least privilege, and server-side authorization.
- Staff financial data is hidden by default. Exceptions must be explicit, narrowly scoped, logged, and separated between viewing, approving, and executing.
- Sensitive administrative actions require audit records.
- Attendance and task records may support management review but must not trigger automatic salary deductions. Complaints, alerts, or missing activity records are signals for documented review, including the employee's response and applicable local law.
- No covert keystroke or screen surveillance.

## Initial technical stack

- Next.js 14 App Router
- React 18
- TypeScript
- Prisma ORM
- PostgreSQL hosted by Neon
- Resend for transactional email
- Cloudflare Turnstile for abuse prevention
- Upstash Redis for rate limiting and short-lived coordination
- Vercel for web deployment
- Playwright for end-to-end testing

This is the intended baseline, not evidence that external services are connected. Recheck versions and provider terms before production deployment.

## Account and security requirements

The intended initial account flow is passwordless email verification:
- Six-digit one-time code with a 10-minute expiry.
- Store only a secure hash of the code, never the raw code.
- Rate-limit code requests and verification attempts.
- Invalidate codes after successful use and prevent replay.
- Protect authentication and account-changing endpoints against brute force, enumeration, CSRF, and abuse as applicable.
- Validate untrusted input on the server.
- Enforce authorization on the server for every protected operation; hiding a UI control is not authorization.
- Keep secrets in deployment environment variables. Never commit `.env` files or expose secrets in client bundles or logs.
- Use secure, HttpOnly, SameSite cookies for sessions where applicable.
- Add security headers, dependency review, backups, migration review, and automated tests before production.
- Never claim the system is completely unhackable.

## Privacy, advertising, and game-policy constraints

- Design for GDPR and applicable European privacy rules, including transparent consent and cookie controls where required.
- Never reward users for clicking ordinary ads or manufacture ad impressions/clicks.
- Review rewarded-ad implementations against the specific provider's current policies. Do not assume platform points or external game currency are eligible rewards.
- Never ask for a member's game password.
- Do not imply official affiliation, endorsement, or partnership with a game publisher.
- Review each game's current trademark, content, tournament, prize, and commercial-use policies before launching related features.
- Do not use PUBG Mobile logos, official artwork, or UC branding as MT ARENA brand assets without required rights or permission.
- Obtain any required tournament authorization before running events that need it.

## Global readiness

Support five languages: English (the default at launch, LTR), Arabic (RTL), Hindi (LTR), Portuguese (LTR), and German (LTR). Support member locale and time zone; region-aware content, currency display, pricing, and feature availability; and region-specific privacy, payment, advertising, and tournament rules. Global architecture does not mean launching every country or feature at once.

## Phased delivery roadmap

1. Repository foundation, documentation, design system, and standards.
2. Database schema, migrations, environment configuration, and authorization foundations.
3. MT HOME and responsive navigation.
4. Authentication, member accounts, MT ID, and game profiles.
5. MT STUDIO and content moderation.
6. Creator Hub and Map Creators.
7. Tasks, points, wallets, referrals, and redemption workflow.
8. MT STYLE STORE.
9. Tournament module and organizer controls.
10. Marketplace, advertisers, and sponsors.
11. Consent management, privacy, and advertising integrations.
12. Owner console, staff controls, audit trails, and financial reporting.
13. VIP, MT LIVE, and native mobile applications when justified.

Every phase requires acceptance criteria, code review, automated checks, and documented limitations before the next phase begins.

## Repository conventions

- Keep application code, database schema, tests, and documentation in clearly named directories.
- Never commit `.env`, credentials, API tokens, private keys, production database URLs, or user data.
- Commit a sanitized `.env.example` with variable names and safe placeholders only.
- Use reviewed database migrations. Do not use destructive schema changes or production `db push` as a substitute for migrations.
- Prefer small, reviewable commits with clear messages.
- Test authentication, authorization, points/ledger integrity, tournament eligibility, and sensitive owner actions.
- Record security decisions and unresolved risks in `docs/`.

## Current implementation status

| Area | Status |
|---|---|
| Product scope and architecture | Documented baseline |
| Repository foundation | In progress |
| Application UI | Not verified in this repository |
| Database and migrations | Not verified in this repository |
| Authentication and sessions | Not implemented/verified |
| RBAC and owner console | Not implemented/verified |
| Points, wallets, and tasks | Not implemented/verified |
| Tournaments and commerce | Not implemented/verified |
| External service integrations | Not connected/verified |
| Automated security and end-to-end tests | Not run |

Update this table only when repository evidence and test results support the change.

## Local development

Requirements: Node.js `>=20.9.0` and npm `>=10.0.0`.

Install the exact dependency versions recorded in the lockfile:

```bash
npm ci
```

Available development and verification commands:

```bash
npm run dev
npm run lint
npm run typecheck
npm run test:e2e
npm run prisma:generate
npm run prisma:validate
npm run build
npm run start
```

The presence of configuration files and a dependency lockfile does not mean the application is complete, that every command has been verified, or that external services are configured or connected. Follow the repository's verified setup instructions before running commands that require local services.

Keep environment values and secrets out of this README and other general documentation. For setup guidance, refer only to approved, redacted project documentation. Never include secret values or credentials in documentation.

## License and third-party assets

No open-source license is granted by this README. Add a license only after the project owner chooses the legal terms. Third-party names, logos, game assets, fonts, and media remain subject to their respective rights and licenses.
