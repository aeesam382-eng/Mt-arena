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

## What this phase is intended to add
The following describes the security and testing changes specified by this phase package. This document alone does not prove that the files were uploaded, that the configuration is active, or that the tests passed.
1. HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, DNS prefetch control, and a Permissions Policy disabling currently unused browser camera, microphone, and geolocation access.
2. Removes the external Google Fonts runtime dependency; UI uses local system fonts.
3. Adds Playwright browser tests for homepage Arabic RTL and all Phase 6 admin preview routes.
4. Adds response-header tests and runs browser tests in GitHub Actions after the production build.
5. Adds CI concurrency control and a job timeout.

## Limits — this is not a security certification
This is baseline hardening and smoke testing, not a penetration test. Admin pages remain static previews. There is no verified live authentication/session flow, server-enforced RBAC, OTP verification, rate limiting, payment processing, or protected admin mutation in this phase.

The Permissions Policy disables browser camera/microphone access for now. If a later browser-based live feature needs them, explicitly scope and review permissions for the relevant routes rather than removing the policy globally.

A Content Security Policy is intentionally deferred until actual script, style, image, media, streaming origins and a nonce strategy are established. An incomplete CSP could break the app or create a false sense of security.

## Approved player data requirements
These are approved platform requirements, not evidence that this phase implements or validates player data:
- Player ID: 5 to 20 numeric digits.
- Player name: 1 to 40 characters.
- Player image: maximum file size 1 MB; WebP or JPEG only; maximum dimensions 512x512 pixels.

The relevant implementation must enforce and test these limits before the corresponding functionality is enabled.

## Localization requirements
The approved platform languages are English, Arabic, Hindi, Portuguese, and German.
- English is the default language.
- Arabic uses RTL layout; English, Hindi, Portuguese, and German use LTR layout.
- The member's account language takes priority during initialization.
- A language change made through the interface must be saved to the member's account.
- The names MT ARENA, MT ID, and MT Studio must not be translated.

These are platform requirements only; this phase does not claim that the complete localization system is implemented or verified.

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
- [ ] Player data validation verified: Player ID is 5–20 numeric digits, player name is 1–40 characters, and player images are limited to 1 MB, WebP/JPEG, and 512x512 pixels maximum.
- [ ] Localization verified for English, Arabic, Hindi, Portuguese, and German; English is the default, Arabic is RTL, the other languages are LTR, account language takes priority during initialization, interface language changes are saved to the account, and MT ARENA, MT ID, and MT Studio remain untranslated.
- [ ] Verify HSTS on the intended HTTPS deployment by inspecting actual response headers and confirming the configured policy is appropriate for the deployment. The package's configuration description is not proof of deployed behavior.
- [ ] CSP remains a pending security gate: define and review the policy against actual application origins and nonce strategy, then test it before enabling it.
- [ ] Verify the CSP `frame-ancestors` directive explicitly. Do not treat `X-Frame-Options` as proof that this separate CSP check is complete.
- [ ] Load/performance checks, database backups and restore test, monitoring/alerts, error reporting, incident response, and rollback plan completed.
- [ ] Manual security review and independent penetration testing of authenticated flows before handling real member or financial data.
- [ ] Staged release: private preview, limited beta, monitored expansion, then public launch after issues are resolved.

## CI meaning
A green GitHub Actions run after upload means install, typecheck, lint, production build, and the newly configured Playwright smoke tests passed. It does not replace privacy/legal review, penetration testing, or production operational checks.

The existence of this checklist or a description of intended package changes is not evidence that any launch gate has passed. Record verification against the relevant implementation, deployment, test run, and review evidence before marking a gate complete.
