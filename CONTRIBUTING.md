# Contributing to CredSeal

Thanks for helping make credentials harder to fake. Bug reports, standards feedback, translations
and pull requests are all welcome.

## Getting set up

Requirements: **Node.js 22.13+** and **pnpm 10** (`corepack enable` gives you the right version).

```bash
pnpm install
pnpm env:init     # creates .env with random secrets
pnpm dev          # API on :4200, web app on http://localhost:5273
```

The API uses an embedded PGlite database in development (no PostgreSQL needed) and loads the
demo data set on first start. Delete `apps/api/data/` to start again from an empty database.

## Before you open a pull request

```bash
pnpm check        # prettier, eslint, typecheck and every test suite
pnpm build        # production builds of core, API and web
```

`pnpm check` is the project's only gate, so please make sure it passes.

## Guidelines

- **Keep the verifier honest.** Anything that changes what makes a credential _Authentic_ needs a
  test in `packages/core/test` or `apps/api/test`, including the failure case.
- **Standards first.** Credentials must stay valid W3C VC 2.0 / Open Badges 3.0 documents and the
  proofs must stay `eddsa-jcs-2022` conformant. The W3C test vector in
  `packages/core/test/conformance.test.ts` must keep passing.
- **No secrets or personal data** in code, tests, fixtures or screenshots. Use `.example` domains.
- **Database changes** go in a new migration in `apps/api/src/db/schema.ts`; never edit a shipped one.
- **User-facing text** is plain and specific: say what happened and what to do next.
- Code style is enforced by Prettier and ESLint; run `pnpm format` before committing.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat: …`, `fix: …`, `docs: …`,
`test: …`, `refactor: …`, `chore: …`.

## Reporting security issues

Please don't open public issues for vulnerabilities: see [SECURITY.md](SECURITY.md).
