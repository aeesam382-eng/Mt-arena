# Phase 3 — MT HOME and design foundation

## Scope
- Responsive MT ARENA home experience for Next.js App Router.
- Arabic RTL document layout and metadata.
- Header, anchor navigation, language indicator, and non-functional MT ID preview.
- Hero section using the black/gold palette with restrained purple accents.
- Product-area cards for multi-game communities, creators, and tournaments.
- Footer clarifying independent platform status.
- Responsive layout and reduced-motion preference support.

## Existing-path correction
The repository currently contains `src/layout.tsx`, `src/page.tsx`, and `src/globals.css`. These are not the App Router route locations. This phase adds the correctly located files under `src/app/`. The old files are intentionally retained in this archive; do not delete them without a later cleanup review.

## Security and privacy
- No user input, authentication endpoint, database query, or external tracking is introduced.
- No secrets or credentials are required.
- Navigation uses internal Next.js links and in-page anchors.
- Language indicator and MT ID text are placeholders only; neither implements switching or login.
- No ad slots, ad requests, rewarded ads, or analytics are included.
- The CSS imports Google Fonts from a third-party host. Review CSP and privacy requirements before production; consider self-hosting licensed font assets.
- No CSP/security headers are configured in this phase.

## Known limitations
- No registration, login, search, tournament registration, creator profiles, or live actions exist.
- Some links target descriptive cards rather than separate routes.
- No build, browser/device, accessibility, dependency, or performance tests have been run from this environment.
- Page status explicitly states that the platform is under development.

## Acceptance checks
- `src/app/layout.tsx`, `src/app/page.tsx`, and `src/app/globals.css` exist.
- Route uses server components only.
- Navigation links are keyboard reachable and have visible focus.
- Layout adapts below 700px.
- Reduced-motion preference is respected.
- No credentials or external game assets are bundled.
