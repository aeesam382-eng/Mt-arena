# MT ARENA — Phase 5: MT Studio & Community Journal

## Included routes
- `/studio` — creator workspace and content-preparation UI.
- `/blog` — community journal discovery UI.
- Both routes use CSS Modules scoped to their route directories.
- Both pages are Server Components and introduce no new package dependencies.

## What this phase does
- Establishes the visual workflow: draft preparation → moderation review → publication.
- Presents article, image, short-video, and guide content types.
- Shows a moderation-readiness checklist and sample journal cards.
- Links the creator workspace and journal together.
- Uses responsive layouts for mobile, tablet, and desktop.

## MT Studio scope clarification
This phase establishes the content-preparation interface and Community Journal UI only.
Paid creator promotion is a separate capability and is not implemented in this phase.
MT ARENA LIVE ULTRA STUDIO is a separate live-streaming capability and is not implemented in this phase.
Nothing in this phase should be interpreted as evidence that paid promotion or live-streaming services are operational.

## Approved player data requirements
The following are approved product requirements, not evidence of implementation or validation in this phase:
- Player ID: 5 to 20 numeric digits.
- Player name: 1 to 40 characters.
- Player image: maximum file size 1 MB; WebP or JPEG only; maximum dimensions 512x512 pixels.

These limits must be enforced and tested in the relevant implementation before the corresponding functionality is enabled.

## Localization requirements
The approved platform languages are English, Arabic, Hindi, Portuguese, and German.
- English is the default language.
- Arabic uses RTL layout; English, Hindi, Portuguese, and German use LTR layout.
- The member's account language takes priority during initialization.
- A language change made through the interface must be saved to the member's account.
- The names MT ARENA, MT ID, and MT Studio must not be translated.

These are platform requirements only; this phase does not claim that the complete localization system is implemented or verified.

## Explicit non-functional boundary
This is a UI foundation only. It does NOT:
- Save drafts or upload files.
- Publish articles or create public posts.
- Authenticate creators or check account permissions.
- Store content in PostgreSQL or connect to object storage.
- Run moderation, copyright checks, malware scanning, or analytics.
- Claim that sample journal cards are real community submissions.

Disabled controls and preview labels are intentional. Do not remove them until the corresponding secure backend is implemented and tested.

## Security and product requirements before enabling submissions
1. Require an authenticated MT ID session and server-side creator permission checks.
2. Validate all text and metadata on the server; enforce length and content-type limits.
3. Upload files through a controlled flow with size limits, MIME sniffing, malware scanning, safe object keys, and private quarantine until approval.
4. Keep uploaded media private until moderation approval; never trust a client-provided approval state.
5. Prevent content creators from reviewing or approving their own submissions.
6. Separate submission, review, and final-approval permissions; do not allow one role to bypass the required review and approval separation.
7. Record each review decision, reviewer identity, timestamps, and related audit events in the audit log.
8. Protect mutations with origin/CSRF controls, rate limits, and abuse monitoring.
9. Provide copyright reporting, takedown, appeal, and community-guideline processes.
10. Add accessible status feedback and tests for draft, review, rejection, approval, and publication states.

## Upload instructions
Upload the five files in this archive to the exact paths shown. These are new paths and should be added without deleting or replacing existing files.

## Verification
- Static package/path inspection only.
- This document does not assert that CI has passed for this phase.
- Verify the relevant GitHub Actions run and its result before relying on or reporting CI status for this phase.
- A successful CI run verifies only the configured checks; it is not a security audit or proof that content workflows are operational.
