# MT ARENA Phase 4.1 hotfix

The Phase 4 CI run installed dependencies, passed TypeScript and ESLint, then failed at production build because `src/app/(account)/login/page.tsx` imported `./account.module.css`, which does not exist in the login directory.

This replacement changes the import to `../register/account.module.css`, matching the shared stylesheet's actual path. Upload this file by replacing the existing login page. Then wait for a fresh GitHub Actions run.

Do not proceed to Phase 5 until the fresh CI run passes install, typecheck, lint, and production build. This hotfix has not itself been built locally.
