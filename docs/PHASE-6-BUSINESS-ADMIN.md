# MT ARENA — Phase 6: Business & Administration UI Foundation

## Included routes
- `/admin` — OWNER administration overview.
- `/admin/tournaments` — tournament operations preview.
- `/admin/business` — ads, sponsorships, VIP/LIVE and creator-promotion preview.
- `/admin/team` — team, role access, attendance, contracts and payroll governance preview.
- Shared shell: `src/components/admin-shell.tsx` and `admin-shell.module.css`.
- Shared admin page styles: `src/app/(admin)/admin/admin.module.css`.

## Product boundaries preserved
- MT OFFICIAL CHANNELS are OWNER-owned channels and are not the paid MT CREATOR PROMOTION product.
- Ads, sponsorships, VIP and paid promotion are presented as separate business modules.
- Financial data (revenue, wallets, transactions, payments and payroll) is OWNER-only by default.
- Any future employee financial permission must be narrow, reasoned, audited, and explicitly granted.
- Separate financial viewing, approval, and execution permissions. A person who executes a payment or refund must not be the sole approver of that same action.
- Keep payment creation, approval, and execution independently authorized and auditable; do not allow an employee to bypass the required separation through another role.
- Tournament launch requires game/publisher policy review, transparent rules, fair result verification, and appeals.
- No fake ad engagement or rewarded ordinary ad clicks/views.
- Staff attendance, task counts, session duration, or complaints alone must never trigger automatic salary deductions or disciplinary action.
- Any proposed employment or payroll action must be based on specific, verified, documented evidence and reviewed by an authorized human before approval.
- Notify the employee of the concern and the evidence relied upon, provide a reasonable opportunity to respond or appeal, and record the response, review, decision, reviewer, and timestamps in an auditable record.
- Apply employment actions only after fair review and in compliance with the employee's local law; do not treat automated attendance or task metrics as proof of misconduct.

## Approved player data requirements
The following are approved platform requirements, not evidence that this phase implements or validates player data:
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
This phase is a static UI foundation only. It does NOT authenticate or authorize administrators, enforce RBAC, create tournaments or campaigns, connect ad/payment/streaming services, store employee or contract records, calculate payroll, or display real analytics. Sample rows are placeholders only.

Do not expose real business, employee, payment, or financial data through these routes until server-side authentication, permission checks, audit logging, data minimization, and tests are implemented.

## Security and legal requirements before activation
1. Establish secure MT ID sessions and server-side authorization on every route and mutation.
2. Enforce deny-by-default RBAC; protect OWNER actions with stronger authentication and audit trails.
3. Keep finance and payroll queries out of employee responses unless a specific permission grants access.
4. Separate view, create, approve, publish, refund, and payment permissions, including distinct approval and execution authority for financial actions.
5. Require CSRF/origin protection, rate limits, input validation, and immutable audit records for privileged actions.
6. For campaigns, add disclosure, consent/CMP support where required, policy review, billing controls and fraud prevention.
7. For tournaments, publish rules, eligibility, prize funding/terms, result verification, dispute and appeal procedures.
8. For staff, localize contract templates and payroll workflows to the worker's jurisdiction; obtain local legal/accounting review.
9. Never auto-deduct salary based solely on session duration, task counts, attendance records, or unverified complaints.
10. Require documented evidence, authorized human review, employee notification, an opportunity to respond or appeal, and an auditable final decision before any proposed salary deduction or disciplinary action.
11. Add automated tests for access denial, cross-role data leakage, OWNER-only finance, approval/execution separation, employee review safeguards, and privileged action audit events.

## Upload instructions
Add all eight files at the exact paths in this archive. They are new paths and do not replace existing project files.

## Verification status
- The archive has static integrity/path checks only.
- This Phase 6 archive has not yet been uploaded or run through repository CI.
- Verify the relevant GitHub Actions run and its result before reporting CI status for the Phase 6 implementation.
- A green CI run confirms configured build checks only; it is not a security audit or legal approval.
