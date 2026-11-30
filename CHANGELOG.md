# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-30

### Added
- Complete 11-round CodeSprint hackathon simulation across 8 guarded phases (`Lobby`, `Problem`, `Tech Stack`, `Features`, `Building`, `Pitch`, `Judging`, `Results`).
- Drag-and-drop team role assignment and pitch slide sequencing with `@dnd-kit/core` and mobile tap/dropdown fallbacks.
- Deterministic seeded PRNG (`lib/rng.ts`), pure scoring engine (`lib/scoring.ts`), and rule-based crew/judge simulation (`lib/crewAI.ts`) playable without external API keys (`USE_LLM=false`).
- Optional server-side OpenAI / Anthropic rewrite layer (`lib/llm.ts`) with prompt-injection delimiters, output sanitization, and daily spend caps.
- Full test suite: Vitest unit tests, Playwright E2E + mobile + keyboard + Axe accessibility specs, security header verification, and API security regression checks.
- Community & CI scaffolding: MIT `LICENSE`, `THIRD_PARTY_NOTICES.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, GitHub Actions CI & CodeQL workflows, and Dependabot config.

### Security
- Added dynamic per-request cryptographic CSP nonces (`middleware.ts`, `app/layout.tsx`) plus HSTS, `X-Frame-Options: DENY`, `nosniff`, strict `Referrer-Policy`, and `Permissions-Policy`.
- Enforced server-side authoritative scoring in `/api/score` alongside same-origin checks, `405` method guards, `415` content-type validation, 10 KB body caps, prototype-pollution/depth checks, and strict Zod `.strict()` schemas.
- Added Zod `PersistedStateSchema` validation in `store/gameStore.ts` to protect against malformed or tampered `localStorage`.
- Added Zod server environment validation (`lib/env.ts`), `.githooks/pre-commit`, `.gitleaks.toml`, and automated bundle secret scanning (`scripts/secret-scan.mjs`).
