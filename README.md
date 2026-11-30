# CodeSprint — Hackathon Rush

**Lead your engineering crew from idea to demo day across an intense 11-round hackathon simulation.**

[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-black?style=flat-square&logo=github)](.github/workflows/ci.yml)
[![CodeQL](https://img.shields.io/badge/CodeQL-Enabled-black?style=flat-square&logo=github)](.github/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Next.js 14](https://img.shields.io/badge/Next.js-14-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-blue?style=flat-square&logo=typescript)](tsconfig.json)

CodeSprint is a full-stack interactive hackathon strategy game built with **Next.js 14 (App Router)**, **TypeScript (strict mode)**, **Tailwind CSS**, **Zustand**, **Zod**, **Framer Motion**, and **@dnd-kit/core**.

Game concept inspired by hackathon simulation games.

> **Live Demo:** _Deploy ready for Vercel (`vercel --prod`) — update this link once deployed._

---

## Features

- **11-Round Guarded Progression**: Enforces strict state-machine transitions across 8 distinct phases: Lobby, Problem, Tech Stack, Features, Building (Sprints 1–4), Pitch Deck, Judging & Q&A, and Final Results.
- **Drag-and-Drop + Accessible Fallbacks**: Role assignment and pitch-deck narrative ordering powered by `@dnd-kit/core`, paired with dropdown and keyboard/tap controls for touch and screen-reader users.
- **Zero-Paid-API Playability (`USE_LLM=false`)**: Runs 100% deterministically out of the box via the seeded PRNG (`lib/rng.ts`) and rule-based crew/judge simulation (`lib/crewAI.ts`), with optional OpenAI or Anthropic polishing when `USE_LLM=true`.
- **Resilient Persistence**: Hydration-safe Zustand `localStorage` state validated by Zod schemas (`store/gameStore.ts`), preventing SSR mismatches and gracefully recovering from corrupted storage.
- **Security Hardened**: Per-request CSP nonces (`middleware.ts`), strict security headers, server-side authoritative scoring (`/api/score`), same-origin enforcement, per-route rate limiting, and LLM prompt-injection delimiters/output sanitization.

---

## Game Flow

1. **Lobby (`Round 1`)**: Set your team lead identity and recruit 3–6 crew members with distinct roles and personalities.
2. **Problem (`Round 2`)**: Draw a random challenge from 15 domains (Fintech, Health, EdTech, Agri, Climate, Logistics, Social, Dev Tools) with up to 2 rerolls.
3. **Tech Stack (`Round 3`)**: Pick technologies across Frontend, Backend, Database, Infra, and AI while monitoring real-time Execution, Feasibility, B2B Viability, and Pitch meters.
4. **Features (`Round 4`)**: Scope features carefully within your build hours budget before the hackathon sprint begins.
5. **Building (`Rounds 5–8`)**: Navigate 4 six-hour sprints featuring random hackathon crises, organizer tips (and occasional traps), crew suggestions, and consensus polls.
6. **Pitch Deck (`Round 9`)**: Sequence your 5 pitch slides into the strongest narrative flow (`Hook → Problem → Solution → Traction → Closing`).
7. **Judging & Q&A (`Round 10`)**: Present to Dr. Chen (Technical), Sarah Kim (Business), and Marcus Rivera (Design) and answer panel Q&A under pressure.
8. **Results (`Round 11`)**: Receive an authoritative `/50` final score, letter grade (`A+` to `F`), breakdown, and replay seed.

---

## Screenshots

| Team Lobby | Tech Stack Architecture |
| :---: | :---: |
| ![Lobby](docs/lobby.png) | ![Tech Stack](docs/stack.png) |

| Sprint Building | Pitch Storytelling | Final Results |
| :---: | :---: | :---: |
| ![Building](docs/building.png) | ![Pitch](docs/pitch.png) | ![Results](docs/results.png) |

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Framework | Next.js 14 (App Router) | SSR, dynamic CSP nonce injection, API Route Handlers |
| Language | TypeScript (strict) | End-to-end type safety with zero `any` |
| Styling | Tailwind CSS | High-contrast monochrome cards + semantic accents |
| State | Zustand (`persist`) | Phase-guarded state machine with Zod hydration guard |
| Validation | Zod | Startup data validation, env checks, strict API DTOs |
| Motion & DnD | Framer Motion, `@dnd-kit/core` | Smooth transitions (`prefers-reduced-motion` aware) & drag-and-drop |
| Testing | Vitest, Playwright, Axe, Lighthouse | Unit tests, E2E browser journeys, accessibility, and performance |

---

## Project Structure

```text
├── app/
│   ├── api/              # Hardened Route Handlers (chat, poll, judge, score, draw, recommend)
│   ├── error.tsx         # Route-level error boundary with safe storage reset
│   ├── global-error.tsx  # Root fallback error boundary
│   ├── layout.tsx        # Dynamic nonce injection + SEO / OpenGraph metadata
│   ├── not-found.tsx     # Custom 404 page
│   ├── opengraph-image.png # Static 1200x630 OpenGraph banner
│   └── page.tsx          # Entry point rendering the game shell
├── components/           # Phase UIs, Stepper, Health Monitor, Chat & Poll widgets
├── data/                 # JSON datasets (problems, techs, features, events, judges) + Zod schemas
├── docs/                 # Captured phase screenshots used in README
├── lib/                  # Pure scoring engine, seeded PRNG, rule-based crew AI, env, LLM & API guards
├── public/               # App SVG favicon
├── store/                # Zustand store with phase guards & Zod persistence validation
├── tests/                # Vitest unit tests, Playwright E2E specs, and QA/security runners
├── types/                # Shared strict TypeScript domain types
└── middleware.ts         # Per-request crypto nonce + CSP + security headers
```

---

## Getting Started

### Prerequisites

- Node.js **20+**
- npm **10+**

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Setup (Optional)

Copy `.env.example` to `.env.local`:

```env
USE_LLM=false
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
LLM_DAILY_CAP=100
```

> The game works 100% locally with `USE_LLM=false` and requires no API keys.

### 3. Run Locally

```bash
# Development server
npm run dev

# Production build & server
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `USE_LLM` | No | `false` | Enables optional LLM tone rewriting (`true` or `false`) |
| `OPENAI_API_KEY` | No | `""` | Server-only OpenAI key (used if `USE_LLM=true`) |
| `ANTHROPIC_API_KEY` | No | `""` | Server-only Anthropic fallback key (used if `USE_LLM=true`) |
| `LLM_DAILY_CAP` | No | `100` | Global daily LLM rewrite cap across requests (5-minute/daily safety cap) |
| `NEXT_PUBLIC_APP_URL` | No | `http://localhost:3000` | Public canonical origin used for OpenGraph metadata (`metadataBase`) |

---

## How Scoring Works

Scores are calculated purely in `lib/scoring.ts` and recomputed server-side by `/api/score` from authoritative recorded choices:

1. **Four Meters (`0–100` each)**:
   - **Execution**: Tech velocity, shipped features, and sprint event outcomes.
   - **Feasibility**: Architecture synergy across categories, high-risk penalties (`risk > 25`), and stack-bloat penalties (`> 6` technologies).
   - **B2B Viability**: Commercial features, monetization depth, and Q&A clarity.
   - **Pitch Strength**: Storytelling slide order (`Hook → Problem → Solution → Traction → Closing`), crew polls, and demo polish.
2. **Three Judges (`0–10` each, `30` pts max)**:
   - **Dr. Chen (Technical)**: Weighted toward Execution & Feasibility.
   - **Sarah Kim (Business)**: Weighted toward B2B Viability & Pitch.
   - **Marcus Rivera (Design)**: Weighted toward Pitch & Execution.
3. **Final Grade (`0–50` pts)**:
   - `30` pts from Judges + `15` pts from Meter Average + `5` pts from Efficiency Bonus (`A+` at `≥48` down to `F` below `15`).

---

## Testing & Verification

| Command | Purpose |
| :--- | :--- |
| `npm run lint` | Run ESLint with Next.js strict rules |
| `npm run typecheck` | Run strict TypeScript typecheck (`--noUnusedLocals --noUnusedParameters`) |
| `npm test` | Run Vitest unit & security helper suites |
| `npx vitest run --coverage` | Run Vitest with coverage thresholds |
| `npm run build` | Build production Next.js bundle |
| `npm run test:e2e` | Run Playwright full-game, mobile, offline, Axe, and keyboard tests |
| `npm run security` | Run secret/bundle scan, lint, security header check, and API security tests |
| `npm run prepush` | Run full pre-push PASS/FAIL checklist (secrets, PII, `.env`, large files, audit, build, tests) |
| `node tests/scripts/run-lighthouse.mjs` | Run Lighthouse Performance & Accessibility audit |

---

## Security Summary

- **Strict CSP & Headers**: Every response carries per-request crypto nonces (`'strict-dynamic'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS, and `poweredByHeader: false`.
- **Zero Client Key Exposure**: Server keys use `import "server-only"`, are validated with Zod (`lib/env.ts`), and never appear in browser chunks (verified by `tests/scripts/secret-scan.mjs`).
- **Authoritative Scoring**: `/api/score` recalculates meters, judge scores, and final grades strictly from valid dataset IDs and choice indices, rejecting tampered/forged meter inputs (`400`).
- **LLM Guardrails**: Untrusted prompt inputs are wrapped in `<untrusted_data>` delimiters, constrained to 400 chars input / 120 tokens output, stripped of HTML/URLs/scripts before returning, and capped per IP and globally.

See [SECURITY.md](SECURITY.md) for full details and reporting guidelines.

---

## Roadmap

- Optional multiplayer spectator room links (read-only seed sharing)
- Custom JSON problem/tech pack importer validated via Zod
- Extended tournament mode with multi-round leaderboard replay

---

## License & Credits

- Licensed under the [MIT License](LICENSE).
- Third-party dependency licenses are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
