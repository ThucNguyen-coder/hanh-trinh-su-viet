# Copilot instructions

Follow `AGENTS.md` at the repo root. Key rules:

- Monorepo: `apps/web` (Next.js App Router + Babylon.js), `apps/api` (NestJS, `/api/v1`), `packages/shared` (Zod schemas).
- The web app never talks to SQL Server and never contains SQL. The API only calls parameterized stored procedures.
- Validate input at the API boundary with Zod schemas from `packages/shared`.
- Auth tokens live in httpOnly cookies, never localStorage.
- TypeScript strict, ESM: relative imports end in `.js`.
- Code and commit messages in English; user-facing text and docs in Vietnamese.
- Never invent historical facts: every historical record needs a real `source` or `needs_verification: true`.
- Every change ships with tests.
