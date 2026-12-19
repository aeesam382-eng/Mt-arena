# MT ARENA — Phase 7: Security & Launch

## Package contents
- `next.config.mjs` — REPLACE existing file; retains current Next.js options and adds baseline HTTP security headers.
- `src/app/globals.css` — REPLACE existing file; removes the external Google Fonts import and uses local system fonts.
- `.github/workflows/ci.yml` — REPLACE existing workflow; adds Playwright Chromium and end-to-end smoke tests.
- `playwright.config.ts` — new Playwright production-server configuration.
- `tests/e2e/smoke.spec.ts` — new homepage and Phase 6 admin-route smoke tests.
- `tests/e2e/security-headers.spec.ts` — new response-header assertions.
- `docs/PHASE-7-SECURITY-LAUNCH.md` — this guide and release checklist.

## Upload carefully
This archive has three replacement files and four new files. Replace only the three explicitly marked files, preserve all other repository content, and add the four new files at their exact paths.

## What this phase adds
1. HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, DNS prefetch control, and a Permissions Policy disabling currently unused browser camera, microphone, and geolocation access.
2. Removes the external Google Fonts runtime dependency; UI uses local system fonts.
3. Adds Playwright browser tests for homepage Arabic RTL and all Phase 6 admin preview routes.
4. Adds response-header tests and runs browser tests in GitHub Actions after the production build.
5. Adds CI concurrency control and a job timeout.

## Limits — this is not a security certification
This is baseline hardening and smoke testing, not a penetration test. Admin pages remain static previews. There is no verified live authentication/session flow, server-enforced RBAC, OTP verification, rate limiting, payment processing, or protected admin mutation in this phase.

The Permissions Policy disables browser camera/microphone access for now. If a later browser-based live feature needs them, explicitly scope and review permissions for the relevant routes rather than removing the policy globally.

A Content Security Policy is intentionally deferred until actual script, style, image, media, streaming origins and a nonce strategy are established. An incomplete CSP could break the app or create a false sense of security.

## Mandatory launch gates
- [ ] Secure passwordless MT ID email OTP: short expiry, one-time use, hashed storage, attempt limits, resend cooldown, generic responses, server-side verification.
- [ ] Secure sessions: HttpOnly, Secure, SameSite cookies; rotation; expiry; logout/revocation; CSRF/origin protection.
- [ ] Server-side deny-by-default authorization on every private route, server action, API, and data query.
- [ ] OWNER-only finance enforced before data retrieval; separate view, approve, and execute permissions; audit privileged actions.
- [ ] Turnstile verified server-side and rate limits enforced on registration, login, OTP, and sensitive actions.
- [ ] Secrets stored only in deployment environment variables; rotate any key ever exposed; no secrets in browser bundles or logs.
- [ ] GDPR readiness: privacy notice, lawful basis, data minimization, retention/deletion workflow, data-subject request handling, processor agreements, and EU consent/CMP where applicable.
- [ ] Terms, tournament rules, prize funding/eligibility, publisher/game policy review, advertising disclosures, and local legal review completed.
- [ ] Accessibility, keyboard navigation, reduced motion, RTL/LTR, responsive mobile/tablet, and cross-browser checks completed.
- [ ] Load/performance checks, database backups and restore test, monitoring/alerts, error reporting, incident response, and rollback plan completed.
- [ ] Manual security review and independent penetration testing of authenticated flows before handling real member or financial data.
- [ ] Staged release: private preview, limited beta, monitored expansion, then public launch after issues are resolved.

## CI meaning
A green GitHub Actions run after upload means install, typecheck, lint, production build, and the newly configured Playwright smoke tests passed. It does not replace privacy/legal review, penetration testing, or production operational checks.
