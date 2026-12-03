# Veyra — Backend API & Agent Runtime

**Intelligent revenue and treasury operations for businesses on Celo.**

Veyra connects receivables, policy-gated debtor communication (WhatsApp Business Cloud API), fixed-amount Celo stablecoin checkout (`cNGN` and `USD₮`), independent on-chain verification, Altana non-custodial per-business treasury wallets with scoped revocable session keys, Textile FX v2 stablecoin conversions with ERC-8021 attribution, ERC-8004 agent identity, and deterministic cash-flow intelligence.

> **No Mocks Policy:** This repository contains zero mocked external integrations. Every blockchain, FX, wallet, database, LLM, and messaging adapter talks directly to the live provider endpoint or fails closed with an explicit `INTEGRATION_NOT_CONFIGURED` error when credentials have not yet been supplied.

---

## Verified Live Integrations & Architecture

| Layer | Implementation | Live Status |
| :--- | :--- | :--- |
| **Database** | PostgreSQL (`src/db/migrations/001_init.sql`) | Verified live on Railway Postgres |
| **Celo Mainnet RPC** | `viem` on Chain `42220` (`cNGN` 6 dec, `USD₮` 6 dec) | Verified live |
| **Altana Smart Wallets** | `@altananetwork/sdk@1.2.0` (per-business wallet, scoped sessions, fail-closed `accountHasKey` check, ERC-8021 `appCode`) | Verified live against Celo relay (`CELO`, `USD₮`, `USDC`, `EURm` gas) |
| **Textile FX v2** | `https://api.textilecredit.com/v2` (`cNGN ↔ USD₮`, `includeAttribution: true`, Partner Key or keyless `takerProof`) | Verified live (`/v2/health`, `/v2/rfq/levels`, `/v2/rfq/preview`) |
| **ERC-8004 Identity** | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` on Celo Mainnet | Contract verified live; run `npm run erc8004:register` once registrar wallet is funded |
| **LLM Agent** | Groq (`openai/gpt-oss-120b`) structured tool calling | Verified live |
| **WhatsApp Bot** | Meta Cloud API `v21.0` (`GET/POST /api/v1/webhooks/whatsapp`, HMAC-SHA256 verification, dual Owner Agent + Debtor Reply routing) | Wired against real Graph API; awaiting Meta WABA credentials for live delivery |

---

## Quick Start

```bash
npm install
cp .env.example .env   # Fill in your credentials
npm run db:migrate     # Apply PostgreSQL migrations
npm run verify:live    # Run live integration check (zero mocks)
npm test               # Run unit + live integration test suite
npm run dev            # Start API server on http://localhost:3001
```

## API Surface (`/api/v1`)

- **Health:** `GET /api/v1/health`, `GET /api/v1/health/live-integrations`
- **Auth:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/whatsapp-phone`
- **Businesses & Policies:** `POST/GET /api/v1/businesses`, `GET/PATCH /api/v1/businesses/:businessId`, `POST /api/v1/businesses/:businessId/switch`, `GET/PATCH /api/v1/businesses/:businessId/policies/:policyType`, `POST /api/v1/businesses/:businessId/agent/pause|resume`, `GET /api/v1/businesses/:businessId/activity`
- **Altana Wallet & Permissions:** `POST /api/v1/businesses/:businessId/wallet/provision`, `GET /api/v1/businesses/:businessId/wallet`, `POST /api/v1/businesses/:businessId/wallet/permissions/prepare`, `POST /api/v1/businesses/:businessId/wallet/permissions/:permissionId/confirm`, `POST /api/v1/businesses/:businessId/wallet/permissions/:permissionId/revoke`, `GET /api/v1/businesses/erc8004/:agentId`
- **Receivables & Collections:** `POST/GET /api/v1/businesses/:businessId/receivables`, `POST .../receivables/drafts`, `POST .../receivables/import/preview|commit`, `POST .../receivables/:id/collection-actions`, `GET .../collections`, `GET/POST .../approvals`
- **Payments & Checkout:** `POST /api/v1/businesses/:businessId/payment-requests`, `GET /api/v1/payment-requests/:publicReference`, `POST /api/v1/payment-requests/:publicReference/submit`, `GET /api/v1/businesses/:businessId/payments`
- **Treasury & Textile FX v2:** `GET /api/v1/businesses/:businessId/treasury`, `GET .../treasury/fx-levels`, `POST .../treasury/conversions/quote`, `POST .../treasury/conversions/execute`, `GET .../treasury/conversions`
- **Intelligence:** `GET /api/v1/businesses/:businessId/forecast`, `GET .../briefing`, `GET .../priority`, `POST .../obligations`
- **Owner Agent Chat & WhatsApp Bot:** `POST /api/v1/businesses/:businessId/agent/chat`, `GET .../agent/status`, `GET/POST /api/v1/webhooks/whatsapp`
