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
5. Record moderation decisions, reviewer identity, timestamps, and audit events.
6. Protect mutations with origin/CSRF controls, rate limits, and abuse monitoring.
7. Provide copyright reporting, takedown, appeal, and community-guideline processes.
8. Add accessible status feedback and tests for draft, review, rejection, approval, and publication states.

## Upload instructions
Upload the five files in this archive to the exact paths shown. These are new paths and should be added without deleting or replacing existing files.

## Verification
- Static package/path inspection only.
- GitHub CI passed for the preceding Phase 4.1 commit, not for this Phase 5 archive.
- Run the repository CI after uploading this phase. A successful CI run verifies the configured install/typecheck/lint/build steps; it is not a security audit or proof that content workflows are operational.
