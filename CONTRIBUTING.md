# Contributing to CodeSprint

Thank you for helping improve CodeSprint! Please follow these guidelines so reviews stay fast and consistent.

## Development Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Keep `USE_LLM=false` during normal development so tests remain deterministic and offline-safe.

## Before Opening a Pull Request

All checks below must pass with zero warnings or errors:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run security
npm run prepush
```

## Coding Standards

- **TypeScript Strict Mode**: Never use `any`, non-null assertions without guards, or disabled lint rules without justification.
- **No Secrets or PII**: Never commit `.env*` files (other than `.env.example`), tokens, API keys, or local machine paths. Treat all contributors respectfully and keep discussions focused on code quality. Enable the local pre-commit hook:
  ```bash
  git config core.hooksPath .githooks
  ```
- **Pure Simulation Logic**: Keep scoring rules (`lib/scoring.ts`), PRNG (`lib/rng.ts`), and fallback AI (`lib/crewAI.ts`) deterministic and unit-tested.
- **Data Integrity**: Any changes to `data/*.json` must satisfy `data/schemas.ts` and pass `tests/unit/data.test.ts`.
- **Formatting**: Follow `.prettierrc` (2-space indent, double quotes, semicolons).

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat: add new climate problem prompt`
- `fix: guard invalid feature index in sprint summary`
- `security: tighten rate-limit window on judge route`
- `docs: update environment variables table`
- `chore: update dependency notice versions`

## Pull Request Process

1. Fork the repository and create a topic branch from `main` (e.g., `feat/new-events`).
2. Keep pull requests focused on a single concern.
3. Fill out the [Pull Request Template](.github/pull_request_template.md) with test evidence.
