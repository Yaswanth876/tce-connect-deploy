---
name: verify-phase
description: Check that a finished phase of TCE Connect really works before merging.
---
1. Run backend tests, web build and lint, and mobile type-check. Compare with docs/BASELINE.md.
2. For each "Done when" line of the phase, show the test or screenshot that proves it.
3. For UI changes, use the browser against a local backend and a test database.
4. Search the diff for secrets, console.log of personal data and removed tests.
5. Report PASS or FAIL per line. Do not mark unverified items as PASS.
