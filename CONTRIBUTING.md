# Contributing to Veyra

Thank you for your interest in contributing to **Veyra**! We welcome bug reports, documentation improvements, and well-tested pull requests that align with Veyra's deterministic financial safety standards.

Please note that this project follows our [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

---

## Core Engineering Principles

Before opening a pull request, please keep Veyra's non-negotiable rules in mind:

1. **Zero Mocks for External Integrations:** Blockchain RPCs, Altana smart wallets, Textile FX v2, Meta WhatsApp Cloud API, PostgreSQL, and Groq adapters must speak to real endpoints or fail closed cleanly when credentials are missing.
2. **BigInt-Only Money Math:** Never use IEEE-754 floating-point arithmetic (`Number`) for balances, invoices, conversions, or ledger credits. Always use `src/lib/money.ts`.
3. **Deterministic Policy Enforcement:** LLMs parse natural language and invoke tools, while deterministic TypeScript services own every balance, policy check, dispute pause, opt-out guard, and on-chain verification rule.
4. **Strict Multi-Tenant Isolation:** Every business query and route must verify membership in `business_members` and filter by `business_id`.
5. **ERC-8021 Attribution Integrity:** Every outbound Celo transaction path (backend Altana execution and frontend checkout sends) must preserve ERC-8021 builder attribution.
6. **Never Commit Secrets:** Never commit `.env`, `.env.local`, `.env.owner.local`, API keys, or private keys.

---

## Development Workflow

1. **Fork and clone** the repository:
   ```bash
   git clone https://github.com/OpeyemiMoses/veyra.git
   cd veyra
   ```
2. **Install dependencies:**
   ```bash
   npm install
   cd web && npm install && cd ..
   ```
3. **Create a feature branch** from `main`:
   ```bash
   git checkout -b feat/your-change
   ```
4. **Configure local environment** using `.env.example` and apply migrations:
   ```bash
   cp .env.example .env
   npm run db:migrate
   ```
5. **Verify builds and tests** before opening a PR:
   ```bash
   npm run build
   cd web && npm run build && cd ..
   npm test
   ```

---

## Pull Request Process

- Keep pull requests focused on a single logical change.
- Fill out the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md).
- Update `README.md` or relevant documentation when changing endpoints, environment variables, or architecture.
- Include verification evidence (test output, build output, or CeloScan tx hashes for on-chain changes).

---

## Reporting Issues

- Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md) template for bugs.
- Use the [Feature Request](.github/ISSUE_TEMPLATE/feature_request.md) template for proposals.
- **Do not** open public issues for security vulnerabilities — follow [SECURITY.md](SECURITY.md) instead.
