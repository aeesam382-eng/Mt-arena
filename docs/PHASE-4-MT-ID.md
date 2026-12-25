# Phase 4 — MT ID account experience (UI foundation)

## Scope
- Adds route shells for `/register`, `/login`, `/verify`, and `/dashboard`.
- Introduces a shared MT ID visual shell and responsive CSS module.
- Uses the approved dark, gold, and restrained purple identity.
- Keeps all pages as React Server Components.
- Shows explicit non-active states so no visitor mistakes previews for working authentication.

## Player data requirements
- These are approved platform requirements, not evidence that this phase implements or verifies them.
- Player ID must contain 5 to 20 digits.
- Player name must contain 1 to 40 characters.
- Player profile images must be no larger than 1 MB.
- Accepted player image formats are WebP and JPEG only.
- Player profile images must not exceed 512×512 pixels.

## Localization requirements
- The platform supports English, Arabic, Hindi, Portuguese, and German.
- English is the default language.
- Arabic uses RTL; English, Hindi, Portuguese, and German use LTR.
- The member account language preference takes priority during initialization.
- Language changes made through the interface are persisted to the member account.
- MT ARENA, MT ID, and MT Studio remain untranslated product names in every supported language.
- These requirements do not claim that the UI foundation in this phase implements or verifies the complete localization system.

## Security boundary
- No form collects personal information in this phase.
- No OTP is generated, sent, stored, or verified.
- No session cookie or authentication state is created.
- No database query is performed.
- No password or game credentials are requested.
- Dashboard content is static preview data only and must never be treated as a real user profile.
- Do not enable public registration until server-side validation, Turnstile verification, distributed rate limiting, OTP hashing/expiry/attempt limits, session rotation/revocation, CSRF/origin protections, and abuse monitoring are implemented and tested.

## Phase 3 review findings carried forward
- GitHub Actions CI run for the phase-3 commit failed at `actions/setup-node` because `cache: npm` requires a lock file, and the repository has no `package-lock.json`, `npm-shrinkwrap.json`, or `yarn.lock`.
- This archive updates the workflow to remove the cache dependency and run `npm install` so CI can proceed. This is a temporary bootstrap; create and commit `package-lock.json` from the project's Node/npm environment, then switch CI to `npm ci` for reproducible installs before production.
- Phase 3 CSS imported Google Fonts directly from the browser. The Phase 4 archive includes a replacement `src/app/globals.css` with that external `@import` removed. The design falls back to local system fonts. If a custom Arabic font is added later, prefer Next.js font self-hosting or locally hosted licensed font files.

## Verification status
- Static file/path checks were performed when packaging.
- The GitHub Actions run visible during review failed before dependency installation, type checking, linting, or build.
- This archive has not been installed or built in a local Node environment. Passing static checks is not equivalent to a successful build or security audit.

## Acceptance checklist before Phase 5
1. Upload all paths while preserving the existing files not listed in this archive.
2. Generate and commit a lock file using Node 20/npm 10.
3. Confirm GitHub Actions completes install, typecheck, lint, and build.
4. Review the rendered pages on mobile and desktop.
5. Keep authentication disabled until the security controls listed above are implemented.
