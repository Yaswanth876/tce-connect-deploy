# TCE Connect
Stack: Express + Mongoose (backend/), React + Vite (frontend/), Expo (mobile/), MongoDB Atlas.
Plan: docs/TCE_CONNECT_WORKFLOW.md. API: docs/API_CONTRACT.md.


## Rules
- Work on one phase only. List the files you will change before editing.
- The server enforces every rule. UI checks are only for convenience.
- Never trust role, userId or organizer from the request body.
- Never return password hashes or invite tokens.
- Never commit secrets or .env files. Never touch the production database.
- Enforce uniqueness with database indexes, not only "find then save".
- Event dates are compared as YYYY-MM-DD in Asia/Kolkata.
- Errors are JSON { "error": "message" }. Use 400, 401, 403, 404, 409.
- Add tests for every rule. Never delete or weaken a test to make it pass.
- If something is unclear or conflicts with the plan, stop and ask.
- Update docs/API_CONTRACT.md when an endpoint changes.
