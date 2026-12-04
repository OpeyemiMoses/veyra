# Veyra

**Intelligent revenue recovery and treasury operations for businesses on Celo Mainnet.**

Veyra turns money a business is owed into verified business treasury: it captures receivables via natural-language **WhatsApp Business** chat, web chat, or validated CSV upload; follows up within owner-defined policy guardrails; collects fixed-amount **Celo Mainnet** stablecoin payments (`cNGN` and `USD₮`) straight into each business's dedicated **Altana** non-custodial smart wallet; independently verifies on-chain `Transfer` logs before updating balances; executes authorised `USD₮ ↔ cNGN` conversions on **Textile FX v2** via scoped, 1-tx-revocable Altana session keys with **ERC-8021** attribution; and delivers deterministic cash-flow intelligence that never conflates promises with verified cash.

> **Strict Zero-Mocks Standard:** Every blockchain, wallet, FX, database, LLM, and messaging adapter in this repository talks directly to live production endpoints or fails closed cleanly when credentials are not configured. Nothing is faked or stubbed.

---

## Live Production Deployment

| Surface | Live URL |
| :--- | :--- |
| **Web Application & Landing** | https://veyra-web-production-00c736eb.up.railway.app |
| **Owner Onboarding (`/connect`)** | https://veyra-web-production-00c736eb.up.railway.app/connect |
| **Business Dashboard (`/dashboard`)** | https://veyra-web-production-00c736eb.up.railway.app/dashboard |
| **Dedicated Agent Chat (`/dashboard/chat`)** | https://veyra-web-production-00c736eb.up.railway.app/dashboard/chat |
| **Live Settled Checkout Slip** | https://veyra-web-production-00c736eb.up.railway.app/pay/VEY-MYMBXOM6FU |
| **Backend API Health** | https://veyra-api-production-178c1818.up.railway.app/api/v1/health |

---

## Live Celo Mainnet (`42220`) On-Chain Proofs

Every core capability below has been executed and verified live on **Celo Mainnet (`42220`)** for business workspace **Opeyemi Ventures** (`0x5AFFDeC852B5015d0714601c1aa71E35917cc844`):

| Milestone | On-Chain Details | CeloScan Proof |
| :--- | :--- | :--- |
| **1. Dedicated Altana Business Wallet** | Non-custodial EIP-7702 Altana smart account (`1 Business = 1 Wallet`) | [`0x5AFFDeC8...17cc844`](https://celoscan.io/address/0x5AFFDeC852B5015d0714601c1aa71E35917cc844) |
| **2. ERC-8004 Agent Identity (`#10237`)** | Canonical registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` — Mint + URI registration | [Mint Tx](https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1) · [URI Update Tx](https://celoscan.io/tx/0x2ff72a1b0011cc27a0fec0b1911e41235bcb2bfb4bbd35c4d19a2e6be1ead66a) |
| **3. Debtor Checkout Settlement** | Fixed-amount `1.500000 USD₮` checkout (`VEY-MYMBXOM6FU`) independently verified on Celo (`log_index: 10`, Block `84491057`, `0` ledger drift, duplicate replay blocked) | [Settlement Tx](https://celoscan.io/tx/0xdc1e940de0ae7c9e9fada8292ffc966e321457733e2e5c96a8197d5fe83de215) |
| **4. Altana Scoped Session Key Grant** | `treasury_conversion` session key restricted to `USD₮`, `cNGN`, and Textile FX Celo Reactor (`0xa9AA0a64...35b3`), daily spend cap, 24h expiry — verified on-chain via `accountHasKey` + `getKey` | [Grant Tx](https://celoscan.io/tx/0x65476c47ad2243eda24c6aaedf1f08d656249e0b039bfb4defd4e4170e9eca79) |
| **5. Live Textile FX v2 Swap (`USD₮ → cNGN`)** | Scoped session key executed atomic `approve + swap`: **`1.500000 USD₮ → 2,171.349270 cNGN`** (`0.000299 USD₮` venue fee, `0` post-swap ledger drift) | [Swap Tx](https://celoscan.io/tx/0x1fcd1a319887ee030de2510ae2a6a6aa4d82c3bc935aabcea4bd6ed9b74ec685) |
| **6. 1-Tx On-Chain Session Revocation** | Owner revoked session key in 1 tx (`accountHasKey === false` immediately); subsequent conversion attempt hard-blocked (`403 POLICY_BLOCKED`) | [Revoke Tx](https://celoscan.io/tx/0xc2c5a9ba61e220039ca4c563297344459930dd33dfe6bbaddd1b0b9a064405ca) |
| **7. Live ERC-8021 Tagged Swap (`celo_c871b50d856a`)** | Fresh 24h scoped session grant + atomic Textile FX v2 swap **`1,500.00 cNGN → 1.033104 USD₮`** — on-chain `parseAttribution` verified `["altana", "celo_c871b50d856a", "veyra"]`, `0` ledger drift (`671.35 cNGN` + `1.03 USD₮`) | [Grant Tx](https://celoscan.io/tx/0x5c358996307800dd38847f6d9d780d16f04305078f32c072ba9456200dacbe09) · [Tagged Swap Tx](https://celoscan.io/tx/0x405bea4e9c79c483a8ab27058506bf877fd2881eba3e23f3a2bb476e5e3693e6) |

---

## Live Two-Way WhatsApp Collections & Negotiation Proofs

Verified end-to-end across two real phones on **Meta WhatsApp Cloud API (`v23.0`)** (`+1 555-169-3319` permanent System User token, `13` live inbound/outbound WhatsApp messages persisted with delivery/read receipts) against overdue receivable **Brightline Stores (`NGN 5,000.00`)**:

| Scenario | Debtor Action / Trigger | Live Verified Outcome |
| :--- | :--- | :--- |
| **1. Autonomous Collection Sweep** | Triggered from **Collections** tab (`POST /collections/sweep`) or Veyra Chat | Delivered branded WhatsApp reminder with live fixed-amount checkout link (`VEY-HZJSUFTYSN`, opens cleanly with live `cNGN` \| `USD₮` switcher) |
| **2. Policy-Bounded Instalment** | Debtor replied: *"can i pay half now and the rest next week?"* | Classified `requests_partial_payment`, auto-approved within owner policy, created `payment_arrangements` record + 50% partial checkout link (`VEY-KGZSIFZCWG`, `NGN 2,500.00`), delivered immediately on WhatsApp |
| **3. Discount Escalation + Owner Rejection** | Debtor replied: *"can you give me a 20% discount?"* | Classified `requests_discount`, replied on WhatsApp that discounts require owner sign-off, queued `approve_discount_request` in **Collections → Owner Approvals**; owner clicked **Reject** → rejection notice delivered & read live on debtor's WhatsApp |
| **4. Unverified Payment Claim Guard** | Debtor replied: *"i already paid yesterday"* | Classified `claims_already_paid`, refused to mark paid without on-chain proof, asked debtor for Celo `0x...` transaction hash (which triggers automatic on-chain verification if replied) |
| **5. Dispute Auto-Pause & Resolution** | Debtor replied: *"This invoice is wrong, some items were damaged"* | Classified `disputes_debt`, flipped invoice to `disputed`, paused automated reminders, queued `resolve_dispute` in **Owner Approvals**; owner clicked **Approve** → invoice re-activated & resolution notice delivered/read on debtor's WhatsApp |

---

## Verified Live Integrations & Architecture

| Layer | Implementation | Live Status |
| :--- | :--- | :--- |
| **Frontend (`web/`)** | Next.js 15 + React 19 + Tailwind CSS (`#F5F4EE` warm off-white, `#0A0B0A` ink, `#D7FF32` acid-lime, sticky morphing navbar, perforated receipt-card design system) | Live on Railway (`veyra-web`) |
| **Backend API (`src/`)** | TypeScript + Hono + Zod + BigInt-only decimal money engine (`src/lib/money.ts`) | Live on Railway (`veyra-api`) |
| **Database** | Managed PostgreSQL (`src/db/migrations/001_init.sql`, 22+ tenant-isolated tables, `UNIQUE(chain_id, tx_hash, log_index)` replay guard) | Live on Railway Postgres |
| **Celo Mainnet RPC** | `viem` on Chain `42220` (`cNGN` `0xF6829D...1a4f` 6 dec, `USD₮` `0x48065f...3D5e` 6 dec) | Live-verified |
| **Altana Smart Wallets** | `@altananetwork/sdk@1.2.0` (per-business EIP-7702 smart account, scoped session keys, fail-closed `accountHasKey` + `getKey` enforcement, 1-tx `revokeSession`, ERC-8021 `["altana", "celo_c871b50d856a", "veyra"]`) | Live-verified on Celo Mainnet |
| **ERC-8021 Attribution** | Automatic ERC-8021 Schema-0 suffix (`celo_c871b50d856a`) across both backend Altana executions (`src/integrations/altana/client.ts`) and frontend Checkout wallet sends (`web/src/lib/erc8021.ts`) | Live-verified on-chain (`0x405bea4e...`) |
| **Textile FX v2** | `https://api.textilecredit.com/v2` (`cNGN ↔ USD₮`, `includeAttribution: true`, Partner Key or keyless EIP-712 `takerProof`, decoupled from collection status) | Live-verified bi-directionally (`USD₮ ↔ cNGN`) |
| **ERC-8004 Identity** | Canonical Celo registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | Minted & live (`Agent #10237`) |
| **LLM Operator** | Groq (`openai/gpt-oss-120b` with automatic `429` backoff & fallback to `openai/gpt-oss-20b`), persistent DB chat history, structured tool calling bounded by deterministic policy engine | Live-verified |
| **WhatsApp Business** | Meta Cloud API `v23.0` (`GET/POST /api/v1/webhooks/whatsapp`, HMAC-SHA256 verification, permanent System User token, dual Owner Chat + two-way Debtor Negotiation & Approval Reply routing) | Live-verified two-way on `+1 555-169-3319` |

---

## Core Safety & Financial Principles

1. **Deterministic Rules Own Math & Policy:** The LLM parses natural language and calls tools, while deterministic TypeScript services own every balance, policy check, reminder cap, dispute pause, and cash-flow projection.
2. **On-Chain Proof Only:** Screenshots or chat messages (`"I already paid"`) never mark a receivable paid. Only an independently verified Celo `Transfer` log matching contract, recipient, and non-replayed `(chain_id, tx_hash, log_index)` credits the ledger.
3. **Collection & Treasury FX Are Decoupled:** Checkout settles 1:1 in the receivable's currency (`NGN → cNGN`, `USD → USD₮`). Post-collection FX runs independently so an expired quote or failed swap never un-pays a collected invoice or strands funds.
4. **Promises ≠ Cash:** Verified on-chain treasury, unpaid receivables, debtor promises, disputed balances (excluded from forecasts), and recorded obligations are strictly separated everywhere.
5. **1 Business = 1 Isolated Wallet:** Owners can run multiple businesses under one login with strict `business_id` data isolation, separate policies, separate Altana wallets, and instant pause/revoke controls.

---

## Quick Start (Local Development)

### Backend API
```bash
npm install
cp .env.example .env      # Add PostgreSQL, Groq, WhatsApp, and optional Textile/ERC-8021 env vars
npm run db:migrate        # Apply PostgreSQL schema (src/db/migrations/001_init.sql)
npm run verify:live       # Run live Celo + Textile FX + Altana + Postgres verification
npm test                  # Run unit + live integration test suite (zero mocks)
npm run dev               # Start API server on http://localhost:3001
```

### Frontend (`web/`)
```bash
cd web
npm install
cp .env.local.example .env.local  # Set NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
npm run dev                       # Start Next.js frontend on http://localhost:3000
```

---

## API Surface (`/api/v1`)

- **Health:** `GET /api/v1/health`, `GET /api/v1/health/live-integrations`
- **Auth:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/whatsapp-phone`
- **Businesses & Policies:** `POST/GET /api/v1/businesses`, `GET/PATCH /api/v1/businesses/:businessId`, `POST /api/v1/businesses/:businessId/switch`, `GET/PATCH /api/v1/businesses/:businessId/policies/:policyType`, `POST /api/v1/businesses/:businessId/agent/pause|resume`, `GET /api/v1/businesses/:businessId/activity`
- **Altana Wallet & Permissions:** `POST /api/v1/businesses/:businessId/wallet/provision`, `GET /api/v1/businesses/:businessId/wallet`, `POST /api/v1/businesses/:businessId/wallet/permissions/prepare`, `POST /api/v1/businesses/:businessId/wallet/permissions/:permissionId/confirm`, `POST /api/v1/businesses/:businessId/wallet/permissions/:permissionId/revoke`, `GET /api/v1/businesses/erc8004/:agentId`
- **Receivables & Collections:** `POST/GET /api/v1/businesses/:businessId/receivables`, `POST .../receivables/drafts`, `POST .../receivables/import/preview|commit`, `POST .../receivables/:id/collection-actions`, `POST .../collections/sweep`, `GET .../collections`, `GET .../messages`, `GET/POST .../approvals`
- **Payments & Checkout:** `POST /api/v1/businesses/:businessId/payment-requests`, `GET /api/v1/payment-requests/:publicReference`, `POST /api/v1/payment-requests/:publicReference/submit`, `GET /api/v1/businesses/:businessId/payments`
- **Treasury & Textile FX v2:** `GET /api/v1/businesses/:businessId/treasury`, `GET .../treasury/fx-levels`, `POST .../treasury/conversions/quote`, `POST .../treasury/conversions/execute`, `GET .../treasury/conversions`
- **Intelligence:** `GET /api/v1/businesses/:businessId/forecast`, `GET .../briefing`, `GET .../priority`, `GET/POST .../obligations`, `POST .../affordability-check`
- **Owner Agent Chat & WhatsApp Bot:** `POST /api/v1/businesses/:businessId/agent/chat`, `GET/DELETE .../agent/history`, `GET .../agent/status`, `GET/POST /api/v1/webhooks/whatsapp`
