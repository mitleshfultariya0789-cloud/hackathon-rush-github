# Security Policy

## Supported Versions

Security updates are applied to the latest release on the `main` branch.

| Version | Supported |
| :--- | :--- |
| `1.0.x` (`main`) | Yes |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, pull requests, or discussions.**

If you discover a security issue in CodeSprint:

1. Use **GitHub Private Vulnerability Reporting** under the repository's **Security → Advisories → Report a vulnerability** tab (if enabled on the repository), or contact the maintainer privately via the channel listed on the repository profile.
2. Include a clear description of the issue, affected route/file, reproduction steps, and potential impact.
3. Allow reasonable time for triage and remediation before any public disclosure.

### Expected Response Timeline

- **Initial acknowledgment**: Within 48 hours
- **Triage & severity assessment**: Within 5 business days
- **Fix target**: Critical/High issues prioritized immediately upon confirmation

## Security Controls in Place

- Strict `Content-Security-Policy` with per-request cryptographic nonces (`middleware.ts`)
- Same-origin verification, HTTP `405` method guards, `415` JSON content-type enforcement, 10 KB body limit, prototype-pollution & depth checks (`lib/apiHelpers.ts`)
- Strict `.strict()` Zod DTO validation on every API route (`data/schemas.ts`)
- Authoritative server-side score calculation (`app/api/score/route.ts`)
- Secret validation via Zod (`lib/env.ts`) and build bundle verification (`tests/scripts/secret-scan.mjs`)
- LLM prompt-injection delimiters, output sanitization, and daily per-IP/global spending caps (`lib/llm.ts`)

## Known Architectural Notes & Dependency Audit

- **Dependency Audit Status**: Advisories reported by `npm audit --audit-level=high` for `next@14.2.35`, `zod@3.25.76`, `eslint-config-next@14.2.23`, and dev-only `vitest@2.1.9` require breaking major upgrades (`next@16`, `zod@4`, `vitest@4`). Runtime mitigations remain active: the app does not use Server Actions, Pages i18n routing, or `next/image` remote pattern proxying, and enforces a 10 KB body limit / 100-item array cap before Zod parsing.
- **Rate-Limit & Budget Scope**: In-memory counters (`lib/rateLimit.ts`, `lib/llm.ts`) apply per server instance; enable distributed rate limiting if deploying `USE_LLM=true` at multi-instance scale.
