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
- Any future employee financial permission must be narrow, reasoned, audited, and separate view permission from action permission.
- Tournament launch requires game/publisher policy review, transparent rules, fair result verification, and appeals.
- No fake ad engagement or rewarded ordinary ad clicks/views.
- Staff attendance or complaints alone must not trigger automatic salary deductions. Employment actions require evidence, fair review and compliance with the employee's local law.

## Explicit non-functional boundary
This phase is a static UI foundation only. It does NOT authenticate or authorize administrators, enforce RBAC, create tournaments or campaigns, connect ad/payment/streaming services, store employee or contract records, calculate payroll, or display real analytics. Sample rows are placeholders only.

Do not expose real business, employee, payment, or financial data through these routes until server-side authentication, permission checks, audit logging, data minimization, and tests are implemented.

## Security and legal requirements before activation
1. Establish secure MT ID sessions and server-side authorization on every route and mutation.
2. Enforce deny-by-default RBAC; protect OWNER actions with stronger authentication and audit trails.
3. Keep finance and payroll queries out of employee responses unless a specific permission grants access.
4. Separate view, create, approve, publish, refund, and payment permissions.
5. Require CSRF/origin protection, rate limits, input validation, and immutable audit records for privileged actions.
6. For campaigns, add disclosure, consent/CMP support where required, policy review, billing controls and fraud prevention.
7. For tournaments, publish rules, eligibility, prize funding/terms, result verification, dispute and appeal procedures.
8. For staff, localize contract templates and payroll workflows to the worker's jurisdiction; obtain local legal/accounting review.
9. Never auto-deduct salary based solely on session duration, task counts, or unverified complaints.
10. Add automated tests for access denial, cross-role data leakage, OWNER-only finance, and privileged action audit events.

## Upload instructions
Add all eight files at the exact paths in this archive. They are new paths and do not replace existing project files.

## Verification status
- The archive has static integrity/path checks only.
- The previous Phase 5 commit passed GitHub Actions CI (install, typecheck, lint, production build).
- This Phase 6 archive has not yet been uploaded or run through repository CI.
- A green CI run confirms configured build checks only; it is not a security audit or legal approval.
