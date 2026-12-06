<p align="center">
  <img src="web/src/app/icon.svg" alt="Veyra Logo" width="84" />
</p>

<h1 align="center">Veyra</h1>

<p align="center">
  <strong>Autonomous revenue recovery, two-way WhatsApp collections, and programmable stablecoin treasury operations for businesses on Celo Mainnet.</strong>
</p>

<p align="center">
  <a href="https://youtu.be/OJT_PhwQxeo">Demo Video (2m 30s)</a> ·
  <a href="https://veyra-web-production-00c736eb.up.railway.app">Live App</a> ·
  <a href="https://wa.me/2348125325054?text=Hi%20Veyra%2C%20show%20my%20business%20summary">Live WhatsApp Agent</a> ·
  <a href="https://veyra-api-production-178c1818.up.railway.app/api/v1/health">Live API Health</a> ·
  <a href="https://celoscan.io/address/0x5AFFDeC852B5015d0714601c1aa71E35917cc844">CeloScan Agent Wallet</a>
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/overview.png" alt="Veyra Business Overview" />
      <p align="center"><sub><strong>Business Overview</strong> · Verified Celo balances, unpaid receivables &amp; ranked collection priorities</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/treasury.png" alt="Veyra Treasury Console" />
      <p align="center"><sub><strong>Treasury &amp; Payouts</strong> · Altana smart wallet, Textile FX v2 swap &amp; policy-capped supplier payouts</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/collections.png" alt="Veyra Collections and Owner Approvals" />
      <p align="center"><sub><strong>Two-Way WhatsApp Collections</strong> · Autonomous sweep, Owner Approvals &amp; live debtor feed</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/checkout-proof.png" alt="Veyra Settled Celo Checkout" />
      <p align="center"><sub><strong>Settled Celo Mainnet Checkout</strong> · Verified 1.50 USD₮ payment proof linked to CeloScan</sub></p>
    </td>
  </tr>
</table>

---

## 1. Project Overview

**Veyra** turns unpaid business invoices into verified on-chain treasury. Businesses record receivables through natural-language chat (WhatsApp or web) or validated CSV upload; Veyra follows up with debtors over live two-way **WhatsApp** (`+234 812 532 5054`, powered by PostgreSQL-persisted WhatsApp Multi-Device with optional Meta Cloud API mode), negotiates extensions or partial instalments strictly within owner-defined policy guardrails, escalates discounts, disputes, and off-chain bank/cash claims to an **Owner Approvals** queue, collects fixed-amount **Celo Mainnet (`42220`)** stablecoin payments (`cNGN` and `USD₮`) directly into each business's isolated non-custodial **Altana** smart wallet, independently verifies ERC-20 `Transfer` logs before updating balances, executes authorized `cNGN ↔ USD₮` conversions on **Textile FX v2** via scoped, 1-tx-revocable Altana session keys carrying **ERC-8021** attribution (`celo_c871b50d856a`), and generates deterministic cash-flow intelligence that never conflates promises with verified cash.

| Field | Value |
| :--- | :--- |
| **Category** | Autonomous AI Business Agents · Stablecoin Payments & Treasury (Celo *Agents Open for Business*) |
| **Status** | Live Production Release on Celo Mainnet (`42220`) & Railway |
| **Live Web App** | https://veyra-web-production-00c736eb.up.railway.app |
| **Live Backend API** | https://veyra-api-production-178c1818.up.railway.app/api/v1/health |
| **Repository** | https://github.com/OpeyemiMoses/veyra |
| **ERC-8004 Agent Identity** | `#10237` on Celo Mainnet (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`) |
| **ERC-8021 Attribution Tag** | `celo_c871b50d856a` (`["altana", "celo_c871b50d856a", "veyra"]`) |

> **Strict Zero-Mocks Standard:** Every blockchain, wallet, FX, database, LLM, and messaging adapter in this repository talks directly to live production endpoints or fails closed cleanly when credentials are missing. No external protocol is stubbed or simulated.

---

## 2. Judges Guide

### Project Summary
- **What it does:** Automates the full business accounts-receivable and treasury lifecycle: invoice capture, two-way WhatsApp debtor outreach and negotiation, fixed-amount Celo stablecoin checkout (`cNGN` and `USD₮`), on-chain payment verification, policy-bounded `cNGN ↔ USD₮` treasury conversion on Textile FX v2, gas-safe external supplier payouts (`cNGN`, `USD₮`, and native `CELO`), and cash-flow forecasting.
- **Problem it solves:** Emerging-market SMEs lose working capital to informal WhatsApp invoicing, manual payment chasing, unverified bank-transfer screenshots, and slow cross-currency FX conversion.
- **Core innovation:** Separates **LLM reasoning** (parsing chat and negotiating) from **deterministic financial enforcement** (BigInt ledger math, owner-configurable Settings policy guardrails, on-chain `Transfer` proof, and contract-enforced Altana session keys revocable in 1 transaction).
- **Why it matters:** Demonstrates an AI agent that is genuinely *open for business* on Celo Mainnet, handling real money, real debtors, real FX liquidity, real external merchant payouts, and real owner-controlled safety boundaries.

### Live Demo & Public Surfaces

| Surface | Live URL |
| :--- | :--- |
| **Demo Video (2m 30s)** | https://youtu.be/OJT_PhwQxeo |
| **Landing Page** | https://veyra-web-production-00c736eb.up.railway.app |
| **Owner Onboarding (`/connect`)** | https://veyra-web-production-00c736eb.up.railway.app/connect |
| **Business Dashboard (`/dashboard`)** | https://veyra-web-production-00c736eb.up.railway.app/dashboard |
| **Dedicated Agent Chat (`/dashboard/chat`)** | https://veyra-web-production-00c736eb.up.railway.app/dashboard/chat |
| **Live Settled Checkout Proof Slip** | https://veyra-web-production-00c736eb.up.railway.app/pay/VEY-MYMBXOM6FU |
| **Live WhatsApp Agent (`+234 812 532 5054`)** | https://wa.me/2348125325054?text=Hi%20Veyra%2C%20show%20my%20business%20summary |
| **Privacy Policy** | https://veyra-web-production-00c736eb.up.railway.app/privacy |
| **Backend Health & Live Config** | https://veyra-api-production-178c1818.up.railway.app/api/v1/health |
| **Live Integrations Probe (Celo + Textile + Altana)** | https://veyra-api-production-178c1818.up.railway.app/api/v1/health/live-integrations |
| **Altana SDK Product Review Issue (`#197`)** | https://github.com/altananetwork/altana-sdk/issues/197 |

> **Demo Video (2m 30s Walkthrough):** Watch live on YouTube at https://youtu.be/OJT_PhwQxeo. Covers the full two-way WhatsApp collections flow, fixed Celo payment links, Textile FX v2 swap, external `cNGN` merchant payout to Victor's Tattoo, and Altana 1-tx session revocation (`403 POLICY_BLOCKED`).

### How to Evaluate (5-Minute Walkthrough)
1. **Verify Live Production Health:** Open [`/api/v1/health`](https://veyra-api-production-178c1818.up.railway.app/api/v1/health) to confirm live `postgres`, `groq`, `celoRpc`, `erc8004AgentId: "10237"`, `erc8021AppCodes: ["altana", "celo_c871b50d856a", "veyra"]`, `whatsappProvider: "baileys"`, and `whatsappBaileysStatus: "connected"` (`+234 812 532 5054`).
2. **Inspect the Live Settled Checkout Slip:** Open [`/pay/VEY-MYMBXOM6FU`](https://veyra-web-production-00c736eb.up.railway.app/pay/VEY-MYMBXOM6FU) to see a real settled `1.50 USD₮` Celo Mainnet checkout linked to its CeloScan proof.
3. **Create Your Own Isolated Business Workspace:** Visit [`/connect`](https://veyra-web-production-00c736eb.up.railway.app/connect), register an account with your own WhatsApp number, create a business (`NGN` or `USD`), and provision a dedicated counterfactual **Altana** smart wallet on Celo Mainnet in one click. You can immediately message **[+234 812 532 5054](https://wa.me/2348125325054?text=Hi%20Veyra%2C%20show%20my%20business%20summary)** on WhatsApp to control your own workspace or send live collection reminders to any debtor number.
4. **Test the Dashboard & Agent Workflows:**
   - **Overview:** View verified on-chain balances (`cNGN`, `USD₮`, `CELO`), pending receivables, and ranked **Collection Priorities**.
   - **Receivables:** Create an invoice (or import CSV), generate a fixed-amount checkout link, and open the checkout page to test the live **`cNGN` | `USD₮`** currency switcher powered by Textile FX v2.
   - **Collections:** Inspect **Owner Approvals**, trigger an **Autonomous Collection Sweep**, and review the **Debtor WhatsApp Feed**.
   - **Treasury:** Check live Celo balances vs. internal append-only ledger (reconciliation drift), live Textile FX v2 rates, scoped Altana session key proofs (with CeloScan grant/revoke links), and **Pay Supplier / External Payout** (`cNGN`, `USD₮`, or native `CELO` with an inline gas-safe **`MAX`** button and verified payout receipt history).
   - **Outlook:** View 7d/30d/90d conservative/expected/optimistic cash-flow projections, add upcoming obligations, and run an **Owner Draw Affordability Check**.
   - **Veyra Chat (`/dashboard/chat`):** Click the bottom-right Veyra logo chat button and ask in plain language (e.g., *"What is my verified balance?"*, *"Who owes me money?"*, *"Can I withdraw 500 NGN?"*, or *"Send 100 cNGN to supplier 0x..."*). Chat history persists in PostgreSQL.
   - **Settings:** Use the collapsible settings cards (auto-collapsed with top-right `Edit` buttons once saved) to configure your Owner WhatsApp Number, Collection & Treasury Policy Guardrails, and **Daily Payout Caps** (`cNGN`, `USD₮`, and `CELO` per 24h window), pause/resume the agent, or switch/create isolated business workspaces.

### Onchain Verification (Celo Mainnet, Chain ID `42220`)

Every milestone below was executed and independently verified live on **Celo Mainnet (`42220`)** for business workspace **Opeyemi Ventures** (`0x5AFFDeC852B5015d0714601c1aa71E35917cc844`):

| # | Milestone | Live On-Chain Details | CeloScan Proof |
| :--- | :--- | :--- | :--- |
| **1** | **Dedicated Altana Business Wallet** | Non-custodial EIP-7702 smart account (`1 Business = 1 Wallet`). Holds live `46.35 cNGN`, `1.03 USD₮`, `2.79 CELO` (`0` ledger drift). | [`0x5AFFDeC8...17cc844`](https://celoscan.io/address/0x5AFFDeC852B5015d0714601c1aa71E35917cc844) |
| **2** | **ERC-8004 Agent Identity (`#10237`)** | Canonical registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`. Agent minted and metadata URI registered on-chain. | [Mint Tx](https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1) · [URI Tx](https://celoscan.io/tx/0x2ff72a1b0011cc27a0fec0b1911e41235bcb2bfb4bbd35c4d19a2e6be1ead66a) |
| **3** | **Debtor Checkout Settlement** | Fixed-amount `1.500000 USD₮` checkout (`VEY-MYMBXOM6FU`) verified via ERC-20 `Transfer` log (`Block 84491057`, `log_index: 10`, replay blocked). | [Settlement Tx](https://celoscan.io/tx/0xdc1e940de0ae7c9e9fada8292ffc966e321457733e2e5c96a8197d5fe83de215) |
| **4** | **Scoped Altana Session Key Grant** | `treasury_conversion` session restricted to `cNGN`, `USD₮`, and Textile Reactor `0xa9AA0a64...35b3`, daily cap, 24h expiry (`accountHasKey === true`). | [Grant Tx 1](https://celoscan.io/tx/0x65476c47ad2243eda24c6aaedf1f08d656249e0b039bfb4defd4e4170e9eca79) |
| **5** | **Live Textile FX v2 Swap (`USD₮ → cNGN`)** | Scoped session executed atomic `approve + swap`: **`1.500000 USD₮ → 2,171.349270 cNGN`** (`0.000299 USD₮` fee, `0` post-swap drift). | [Swap Tx 1](https://celoscan.io/tx/0x1fcd1a319887ee030de2510ae2a6a6aa4d82c3bc935aabcea4bd6ed9b74ec685) |
| **6** | **1-Tx On-Chain Session Revocation** | Owner revoked session key in 1 tx (`accountHasKey === false`); follow-up swap hard-blocked (`403 POLICY_BLOCKED`). | [Revoke Tx](https://celoscan.io/tx/0xc2c5a9ba61e220039ca4c563297344459930dd33dfe6bbaddd1b0b9a064405ca) |
| **7** | **Live ERC-8021 Tagged Swap (`cNGN → USD₮`)** | Fresh 24h scoped session + atomic swap **`1,500.00 cNGN → 1.033104 USD₮`**. On-chain `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift. | [Grant Tx 2](https://celoscan.io/tx/0x5c358996307800dd38847f6d9d780d16f04305078f32c072ba9456200dacbe09) · [Tagged Swap Tx](https://celoscan.io/tx/0x405bea4e9c79c483a8ab27058506bf877fd2881eba3e23f3a2bb476e5e3693e6) |
| **8** | **Live External Merchant `cNGN` Payout 1 (Victor's Tattoo, Altana Session)** | Policy-capped external `cNGN` settlement of **`200.00 cNGN`** via Altana scoped session to independent external merchant **Victor's Tattoo** (`0x78b7b043921ee70806c66905e31fc2d9e75455a6`, Block `84581445`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift. | [Payout Tx 1](https://celoscan.io/tx/0x83843e4038ef9efa41b5295933a412585879f9eab984e04e677d159006d3e1fc) |
| **9** | **Live External Merchant `cNGN` Payout 2 (Direct Outer ERC-8021 Tail)** | Direct EIP-7702 smart account payout of **`50.00 cNGN`** (`250.00 cNGN` total paid to **Victor's Tattoo**, Block `84605529`) with `tx.input` ending directly in ERC-8021 Schema 0 magic suffix (`celo_c871b50d856a`, `0` ledger drift), verified by Loops House on-chain indexer. | [Payout Tx 2](https://celoscan.io/tx/0x51782e00437fb0be3f885e61ed52909de0216fe0410bf7c140010870d30a9a3f) |
| **10** | **Altana Celo KeyStore Session Registration (7-Day Scoped Key)** | Granted and registered a 7-day scoped `treasury_conversion` session key (`keyHash: 0x553120c6...1fc2`, `register: true`, `feeToken: CELO`) directly on Altana's Celo KeyStore (`0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c`), making wallet and session publicly verifiable on `explorer.altana.network` / `xp.altana.network` with `0` ledger drift. | [KeyStore Reg Tx](https://celoscan.io/tx/0x54253d31abbe9bf532296b78955e90b5f78c2d766feb1411fecdb4c3384dc5ea) |
| **11** | **High-Ceiling Multi-Asset Payout Session (`cNGN` / `USD₮` / `CELO`)** | Granted a 7-day `external_transfer` Altana session key (`keyHash: 0x28e51c6b...8e5e`, `accountHasKey === true`, `feeToken: CELO`) allowlisting `cNGN`, `USD₮`, and native `CELO` (`0x471EcE...a438`) with business-grade daily ceilings (`5,000,000 cNGN` / `5,000 USD₮` / `1,000 CELO`), customizable downward at zero gas via Settings **Daily Payout Caps**. | [Payout Session Tx](https://celoscan.io/tx/0x84eddf03eeb72c735afa1cd8f9962171d610bb53f33411edeef3545667ece10b) |
| **12** | **Live External Merchant `cNGN` Payout 3 (Josh Hair Saloon, Altana Session)** | Policy-capped external `cNGN` settlement of **`150.00 cNGN`** via Altana scoped session (`external_transfer`) to second independent local merchant **Josh Hair Saloon** (`0xcfe8beed2fa4f7ed3b9339fd3e840a9144a66090`, Block `84640060`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift. | [Payout Tx 3](https://celoscan.io/tx/0x3390943b0eeaf9e38a7e6c464d78f41e50572b3087352c10cc3fa59c42e3c58a) |
| **13** | **Live External Merchant `cNGN` Payout 4 (Grace Nails, Altana Session)** | Policy-capped external `cNGN` settlement of **`150.00 cNGN`** via Altana scoped session (`external_transfer`) to third independent local merchant **Grace Nails** (`0x1f9dfc192e6c9113fc7d1e2676b3b7229fd8361c`, Block `84642928`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift. | [Payout Tx 4](https://celoscan.io/tx/0xeb8bccd8fc67ede95f3e52753978313190355136566c7f12e42a30bc1a666011) |
| **14** | **Live External Merchant `cNGN` Payout 5 (Victor's Tattoo Follow-Up)** | Policy-capped external `cNGN` settlement of **`25.00 cNGN`** via Altana scoped session to **Victor's Tattoo** (`0x78b7b043921ee70806c66905e31fc2d9e75455a6`, Block `84693618`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift (`275.00 cNGN` total to Victor's Tattoo). | [Payout Tx 5](https://celoscan.io/tx/0x8585f14d75143b55da3a67e0560ece02dc5851f5cba4168fe622b8f8836f9d63) |
| **15** | **Live External Merchant `cNGN` Payout 6 (Josh Hair Saloon Follow-Up)** | Policy-capped external `cNGN` settlement of **`25.00 cNGN`** via Altana scoped session to **Josh Hair Saloon** (`0xcfe8beed2fa4f7ed3b9339fd3e840a9144a66090`, Block `84693630`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift (`175.00 cNGN` total to Josh Hair Saloon). | [Payout Tx 6](https://celoscan.io/tx/0xfb55a514eabd817d255e47aef93a7564169f7009383b7aece5049425f7098c96) |
| **16** | **Live External Merchant `cNGN` Payout 7 (Grace Nails Follow-Up)** | Policy-capped external `cNGN` settlement of **`25.00 cNGN`** via Altana scoped session to **Grace Nails** (`0x1f9dfc192e6c9113fc7d1e2676b3b7229fd8361c`, Block `84693645`). `parseAttribution` verified **`["altana", "celo_c871b50d856a", "veyra"]`**, `0` ledger drift (`625.00 cNGN` total settled across 7 live payouts to 3 independent local merchants). | [Payout Tx 7](https://celoscan.io/tx/0xcacc07737b2ea19ad40ba86aae7c45ca5631bf0caa5b2c93003ac80de7079aa5) |

#### Independently Verify ERC-8021 Attribution On-Chain
```bash
node --input-type=module -e "
import { createPublicClient, http } from 'viem';
import { celo } from 'viem/chains';
import { parseAttribution } from '@altananetwork/sdk';
const client = createPublicClient({ chain: celo, transport: http('https://forno.celo.org') });
const tx = await client.getTransaction({ hash: '0x405bea4e9c79c483a8ab27058506bf877fd2881eba3e23f3a2bb476e5e3693e6' });
console.log(parseAttribution(tx.input));
// => { codes: [ 'altana', 'celo_c871b50d856a', 'veyra' ] }
"
```

### Live Two-Way WhatsApp Collections Evidence
Verified end-to-end across two real phones on **Meta WhatsApp Cloud API `v23.0`** (`+1 555-169-3319` permanent System User token, `13` live inbound/outbound WhatsApp messages persisted with delivery/read receipts) against overdue receivable **Brightline Stores (`NGN 5,000.00`)**:

| # | Scenario Tested Live | Real Verified Result |
| :--- | :--- | :--- |
| **1** | **Autonomous Collection Sweep** | Delivered branded WhatsApp reminder with live checkout link (`VEY-HZJSUFTYSN`), opened cleanly on debtor's mobile browser. |
| **2** | **Partial Instalment Request** (*"can i pay half now and the rest next week?"*) | Classified `requests_partial_payment`, auto-approved within policy, created `payment_arrangements` row + 50% partial link (`VEY-KGZSIFZCWG`, `NGN 2,500.00`), delivered on WhatsApp. |
| **3** | **Discount Escalation + Owner Rejection** (*"can you give me a 20% discount?"*) | Classified `requests_discount`, held for owner sign-off, surfaced in **Owner Approvals**; owner clicked **Reject** → rejection notice delivered & read on debtor's WhatsApp. |
| **4** | **Unverified Payment Claim Guard** (*"i already paid yesterday"*) | Classified `claims_already_paid`, refused to mark paid without on-chain proof, asked debtor for Celo `0x...` transaction hash. |
| **5** | **Dispute Auto-Pause + Resolution** (*"This invoice is wrong, some items were damaged"*) | Classified `disputes_debt`, flipped invoice to `disputed`, paused reminders, surfaced in **Owner Approvals**; owner clicked **Approve** → invoice re-activated & resolution notice delivered/read on WhatsApp. |

### Testing Evidence
- **Unit & Date Normalization Tests:** **`8 / 8` tests passing** (`tests/money.test.ts`, `tests/policy.test.ts`, `tests/date.test.ts`).
- **Live End-to-End Integration Suite (`npm test` / Vitest):** **`14 / 14` tests passing** across `4 / 4` test files (zero mocks, live PostgreSQL + Celo Mainnet + Textile FX v2 + Altana + Groq).
- **Production Builds:** Backend `tsc` (`npm run build`) and Frontend Next.js 15 (`cd web && npm run build`) both pass with 0 TypeScript or lint errors.
- **Altana SDK Product Review:** Published reproducible production review ([Issue `#197`](https://github.com/altananetwork/altana-sdk/issues/197)) covering Celo KeyStore registration costs, `feeToken` gas priority, `provisionAlso` defaults, parameter validation, multi-tenant ERC-8004 support, and outer ERC-8021 calldata tailing.

### Important Notes for Judges
- **Live Open WhatsApp Messaging (`+234 812 532 5054`):** Veyra's WhatsApp agent is live and open to any user or judge worldwide via WhatsApp Multi-Device (`@whiskeysockets/baileys`) with PostgreSQL-persisted session state (`baileys_auth_state`, surviving Railway redeploys cleanly). Once you register your **Owner WhatsApp Number** in Veyra, you can message **`+234 812 532 5054`** directly to manage your isolated workspace, and Veyra will send live collection reminders to any debtor phone number you add. Meta WhatsApp Cloud API (`WHATSAPP_PROVIDER=meta`) and `/privacy` also remain built in as an optional enterprise transport.
- **Off-Chain Bank/Cash Settlement Support:** If a debtor pays directly to a business's existing bank account or in cash, the owner can confirm the off-chain settlement via the branded modal in **Receivables** or **Collections -> Owner Approvals** (or by replying in WhatsApp). Veyra marks the receivable paid, expires open links, stops reminders, and notifies the debtor without crediting the on-chain Celo ledger (keeping Celo reconciliation drift strictly at `0`).
- **Textile FX v2 Keyless Mode:** Runs live via EIP-712 `TakerControl` wallet proof (`keyless_taker_proof`) with zero mocked quotes; optionally accepts a `TEXTILE_FX_API_KEY` Partner Bearer key when provisioned.

---

## 3. Problem Statement

Small and mid-sized businesses across emerging markets (wholesalers, distributors, agencies, and local merchants) run customer credit informally over WhatsApp and spreadsheets:
- **Collections leakage:** Owners forget to follow up on overdue invoices or feel awkward chasing repeat customers manually.
- **Unverified payment claims:** Debtors send edited transfer screenshots or say *"I already paid"*, forcing owners to manually reconcile bank apps before releasing goods.
- **No safe delegation:** Giving an AI bot unrestricted wallet access or letting an LLM invent discounts or payment math creates unacceptable financial risk.
- **FX & treasury friction:** Businesses invoicing in Naira (`NGN`) while holding or receiving dollar stablecoins (`USD₮`) face manual exchange steps, opaque rates, and poor cash-flow visibility.

---

## 4. The Solution

Veyra combines a conversational AI operator with strict deterministic financial rails on Celo Mainnet:
1. **Natural Capture, Structured Ledger:** Owners add receivables via chat, form, or CSV; every figure is stored in BigInt minor units (`src/lib/money.ts`) with zero floating-point drift.
2. **Policy-Bounded Autonomous Collections:** Veyra conducts two-way WhatsApp outreach, grants extensions or partial payment plans *only* within owner-configured limits, and automatically escalates discounts, disputes, and payment claims.
3. **Trustless On-Chain Settlement + Owner-Verified Off-Chain Reconciliation:** Every payment link binds a fixed amount, token contract, and business smart-wallet recipient, and only an independently verified Celo ERC-20 `Transfer` log credits the on-chain ledger. When a repeat customer pays directly to the business's existing bank account or in cash, Veyra never trusts the debtor's claim blindly; it escalates to **Owner Approvals** so the owner can confirm the bank/cash receipt in one click (dashboard modal or WhatsApp), immediately marking the invoice paid, expiring open links, stopping reminders, and sending a WhatsApp receipt while keeping Celo on-chain ledger drift strictly at `0`.
4. **Non-Custodial Scoped Treasury:** Each business gets its own Altana smart wallet (`1 Business = 1 Wallet`). Conversions on Textile FX v2 run via contract-enforced session keys with explicit contract allowlists, daily caps, expiry, and 1-tx owner revocation.
5. **Honest Cash-Flow Intelligence:** Verified on-chain cash, unpaid receivables, debtor promises, disputed invoices, and scheduled obligations are strictly separated in every forecast and affordability check.

---

## 5. Key Features

| Feature | How It Works | Why It Matters |
| :--- | :--- | :--- |
| **Two-Way WhatsApp Collections & Scheduled Sweeps** | Live WhatsApp Multi-Device (`@whiskeysockets/baileys` with PostgreSQL session persistence, plus optional Meta Cloud API `v23.0` mode) routes owner messages to their isolated Owner Agent and debtor replies through a prompt-injection-hardened intent classifier (`willing_to_pay`, `needs_more_time`, `requests_partial_payment`, `requests_discount`, `disputes_debt`, `claims_already_paid`, `opt_out`), paired with an in-process background scheduler (`COLLECTION_SWEEP_INTERVAL_MINUTES=60` in production) for hands-free periodic sweeps. | Automates follow-ups and instalment plans on a steady cadence while pausing immediately on disputes or `STOP` opt-outs and notifying debtors when owners approve/reject escalations or confirm off-chain bank/cash payments. |
| **Fixed-Amount Celo Checkout (`cNGN` \| `USD₮`)** | Generates shareable `/pay/[reference]` links with live Textile FX v2 cross-currency preview, auto-polling Celo confirmation (`15×2s`), replay protection (`UNIQUE(chain_id, tx_hash, log_index)`), and automatic ERC-8021 `celo_c871b50d856a` calldata tagging. | Debtors can pay in Naira (`cNGN`) or Dollars (`USD₮`) with one wallet click; owners get verifiable on-chain finality instead of screenshots. |
| **Owner-Verified Off-Chain Settlement (Bank Transfer / Cash)** | When a debtor pays directly into a business's existing bank account or in cash (`claims_already_paid`), Veyra refuses to auto-close the invoice and routes it to **Owner Approvals**. Once the owner confirms receipt via the branded **Confirm Off-Chain Payment** modal (in **Receivables** or **Collections**) or via WhatsApp/web chat (`confirm_offchain_payment`), Veyra marks the receivable paid, expires active payment links, stops follow-up reminders, records a full audit trail (`paid_offchain`), and sends a confirmation receipt to the debtor without crediting the Celo on-chain ledger. | Real-world SMEs receive hybrid payments: many repeat customers already have the merchant's bank account number saved. Supporting owner-verified off-chain reconciliation prevents embarrassing duplicate reminders to customers who already paid by bank/cash while preserving `0` on-chain reconciliation drift and zero blind trust in debtor claims. |
| **Dedicated Altana Smart Wallets & Scoped Sessions** | Provisions an isolated EIP-7702 Altana smart account per business. Owner authorizes restricted `treasury_conversion` session keys (allowlist + spend cap + expiry) verified on-chain via `accountHasKey` + `getKey`, revocable in 1 tx. | Eliminates pooled custody risk and guarantees the agent can never move funds outside owner-approved contracts and caps. |
| **Decoupled Textile FX v2 Swaps & Multi-Asset Supplier Payouts (`cNGN` / `USD₮` / `CELO`)** | Quotes and executes atomic `approve + swap` (`cNGN ↔ USD₮`) via Textile FX v2 AND policy-capped external payouts in `cNGN`, `USD₮`, or native `CELO` (via Celo's native ERC-20 interface `0x471EcE...a438`) through `POST /api/v1/businesses/:id/treasury/payout` and the `send_supplier_payout` agent tool. Includes an inline gas-safe **`MAX`** button (reserving `0.15 CELO` for relay/gas fees) and Settings-configurable 24h **Daily Payout Caps**. | Lets businesses hedge Naira/Dollar liquidity and settle real local merchants (verified live with **Victor's Tattoo**) without getting blocked by hardcoded caps or running out of gas, while blocking self-transfers and keeping `0` ledger drift. |
| **Deterministic Cash-Flow Outlook & Affordability Check** | Computes `7d` / `30d` / `90d` conservative, expected, and optimistic projections separating verified cash from promises and excluding disputed balances, plus an **Owner Draw Affordability Check** against scheduled obligations. | Prevents owners from over-withdrawing based on uncollected promises. |
| **Persistent Veyra Agent Chat (`/dashboard/chat`)** | Dedicated full-page assistant backed by Groq (`openai/gpt-oss-120b` with automatic `429` retry & fallback to `openai/gpt-oss-20b`), executing deterministic backend tools with PostgreSQL-persisted conversation history. | Lets owners run collections sweeps, inspect balances, add invoices, trigger payouts, and check affordability in plain English. |
| **Multi-Business Workspaces & Collapsible Guardrail Settings** | Single login supports multiple isolated businesses (`business_id` scoped) with independent wallets, collapsible Settings cards (`Owner WhatsApp Number`, `Collection & Treasury Policy Guardrails`, and `Daily Payout Caps`) with top-right `Edit` toggles, and instant agent pause/resume. | Mirrors real SME owners operating multiple storefronts with clean, uncluttered controls. |

---

## 6. How It Works

```mermaid
sequenceDiagram
    actor Owner
    participant Web as Veyra Dashboard / Chat
    participant API as Veyra API (Hono + Policy Engine)
    participant WA as Meta WhatsApp Cloud API
    actor Debtor
    participant Celo as Celo Mainnet (Altana + Textile FX v2)

    Owner->>Web: Create business + Provision Altana wallet + Add receivable
    Owner->>API: Trigger Collection Sweep (Dashboard or Chat)
    API->>WA: Send reminder + fixed checkout link (/pay/VEY-...)
    WA-->>Debtor: Receives WhatsApp reminder & checkout link

    alt Debtor negotiates (instalment / discount / dispute)
        Debtor->>WA: Replies in natural language
        WA->>API: HMAC-verified inbound webhook
        API->>API: Intent classification + deterministic policy check
        alt Within policy (e.g. 50% partial plan)
            API->>WA: Auto-generate partial checkout link & reply
        else Requires owner approval (discount / dispute)
            API->>Web: Queue in Owner Approvals (auto-pause if disputed)
            Owner->>Web: Click Approve or Reject
            API->>WA: Deliver owner's decision live to debtor
        end
    end

    Debtor->>Celo: Pay fixed cNGN / USDT via Checkout (ERC-8021 tagged)
    API->>Celo: Verify Transfer log + block confirmations (zero replay)
    API->>API: Credit append-only ledger & mark receivable paid
    Owner->>API: Execute cNGN <-> USDT conversion (scoped Altana session)
    API->>Celo: Atomic approve + Textile FX v2 swap (ERC-8021 tagged)
```

---

## 7. System Architecture

```mermaid
flowchart LR
    subgraph Clients["User Surfaces"]
        Landing["Next.js 15 Web App<br/>(/, /connect, /dashboard, /dashboard/chat)"]
        Checkout["Public Checkout<br/>(/pay/[reference] + ERC-8021)"]
        WhatsApp["WhatsApp Phones<br/>(Owner & Debtors)"]
    end

    subgraph Backend["Veyra Backend API (Hono + TypeScript)"]
        Routes["REST + Webhook Routes (/api/v1)"]
        Agent["Groq Tool-Calling Operator<br/>(120b + 20b fallback)"]
        Policy["Deterministic Policy &<br/>BigInt Money Engine"]
        Services["Receivables · Messaging · Payments<br/>Treasury · Wallet · Forecast"]
    end

    subgraph Data["Managed Storage"]
        PG["PostgreSQL (28 Tables)<br/>Tenant-Isolated + Append-Only Ledger"]
    end

    subgraph Chain["Celo Mainnet (Chain 42220)"]
        Altana["Altana EIP-7702 Smart Wallets<br/>(Scoped Sessions + ERC-8021)"]
        ERC8004["ERC-8004 Identity Registry<br/>(Agent #10237)"]
        Textile["Textile FX v2 Reactor<br/>(cNGN <-> USDT)"]
        Tokens["cNGN & USDT ERC-20 Contracts"]
    end

    Landing --> Routes
    Checkout --> Routes
    Checkout --> Tokens
    WhatsApp <--> Routes
    Routes --> Policy
    Routes --> Agent
    Agent --> Services
    Policy --> Services
    Services --> PG
    Services --> Altana
    Altana --> Textile
    Altana --> ERC8004
    Services --> Tokens
```

### Architectural Highlights
- **Frontend (`web/`):** Next.js 15 App Router, React 19, Tailwind CSS, `viem` for ABI encoding and browser wallet interaction, and pure-TS ERC-8021 suffix encoding (`web/src/lib/erc8021.ts`).
- **Backend (`src/`):** TypeScript + Hono REST API with Zod request validation, salted `scrypt` password hashing, opaque SHA-256-indexed bearer sessions, AES-256-GCM encryption for session key material at rest, and deterministic BigInt arithmetic (`src/lib/money.ts`).
- **Database (`src/db/migrations/001_init.sql`):** 28 tenant-isolated PostgreSQL tables including `businesses`, `business_wallets`, `agent_identities`, `business_agent_instances`, `agent_permissions`, `business_policies`, `debtors`, `receivables`, `payment_arrangements`, `payment_requests`, `payments`, `ledger_entries`, `conversions`, `messages`, `debtor_responses`, `agent_conversations`, `obligations`, `approvals`, `audit_events`, and `webhook_events`.
- **Replay & Drift Guarantees:** `payments` enforces `UNIQUE (chain_id, tx_hash, log_index)`; `ledger_entries` is strictly append-only with unique `idempotency_key`; live treasury reads compare on-chain `balanceOf` against internal ledger balances to report exact reconciliation drift.

---

## 8. Technology Stack

| Category | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | Next.js `15.5.29`, React `19.0.0`, Tailwind CSS `3.4.17`, `lucide-react`, `viem` | Editorial perforated receipt-card UI, onboarding, dashboard, chat, official SVG favicon/FAB, and public Celo checkout |
| **Backend** | TypeScript `5.7.2`, Hono `4.6.16`, `@hono/node-server`, Zod `3.24.1`, `csv-parse` | Strictly typed API, deterministic policy/forecast engines, CSV import, webhook processing |
| **Database** | PostgreSQL (`pg` `8.13.1`) | 28-table relational store, append-only financial ledger, persistent chat & message history |
| **Blockchain & Wallets** | Celo Mainnet (`42220`), `viem` `2.21.58`, `@altananetwork/sdk` `1.2.0` | On-chain `Transfer` verification, per-business EIP-7702 smart wallets, scoped session keys, ERC-8004 & ERC-8021 |
| **FX & Liquidity** | Textile FX v2 (`https://api.textilecredit.com/v2`) | Indicative & firm RFQ quotes and atomic on-chain `cNGN ↔ USD₮` settlement |
| **AI / LLM** | Groq (`openai/gpt-oss-120b` + automatic `openai/gpt-oss-20b` fallback) | Owner conversational tool calling and prompt-injection-isolated debtor intent classification |
| **Messaging** | Meta WhatsApp Business Cloud API (`v23.0`) | Two-way owner chat, autonomous debtor outreach, approval notifications, delivery/read webhooks |
| **Hosting & Infra** | Railway (`veyra-web`, `veyra-api`, managed `Postgres`) | Continuous production hosting with TLS and environment secret management |
| **Testing & Tooling** | Vitest `2.1.8`, `tsx` `4.19.2` | Deterministic unit tests + live zero-mock integration test suite |

---

## 9. Integrations and Ecosystem

All smart contracts below are **live Celo Mainnet (`42220`) external ecosystem contracts** integrated directly by Veyra (Veyra deploys no custom Solidity contracts; all smart-account policy enforcement uses Altana's audited account validator):

| Integration | Mainnet Address / Endpoint | What It Enables in Veyra | Status |
| :--- | :--- | :--- | :--- |
| **Celo Mainnet RPC** | `https://forno.celo.org` (Chain `42220`) | Direct ERC-20 balance reads, receipt & `Transfer` log verification, and confirmation checks | Live-verified |
| **cNGN Token** | `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` (6 dec) | Naira-denominated invoice settlement, FX swaps, and merchant payouts | Live-verified |
| **USD₮ Token** | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` (6 dec) | USD-denominated invoice settlement, FX swaps, and supplier payouts | Live-verified |
| **Native CELO (ERC-20 Interface)** | `0x471EcE3750Da237f93B8E339c536989b8978a438` (18 dec) | Gas fee payments and policy-capped native `CELO` payouts with gas safety reserve | Live-verified |
| **Altana Smart Wallets & KeyStore** | `@altananetwork/sdk@1.2.0` · KeyStore `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | Non-custodial 1-business-1-wallet provisioning, scoped session keys, Celo KeyStore registration, 1-tx revocation, `accountHasKey`/`getKey` verification | Live-verified |
| **ERC-8004 Identity Registry** | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | Verifiable on-chain agent identity (**Agent `#10237`**) | Minted & live |
| **ERC-8021 Builder Attribution** | Code `celo_c871b50d856a` | Automatic Schema-0 attribution suffix on both backend Altana calls and frontend Checkout sends | Live-verified on-chain |
| **Textile FX v2** | `https://api.textilecredit.com/v2` · Reactor `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | Live `cNGN ↔ USD₮` FX rates, checkout currency switching, and atomic treasury swaps | Live-verified bi-directionally |
| **WhatsApp Messaging (`Baileys` + `Meta Cloud API`)** | `@whiskeysockets/baileys` (`+234 812 532 5054`, Postgres session store) + `graph.facebook.com/v23.0` | Open two-way multi-tenant owner & debtor messaging with automatic reconnect across redeploys and optional Meta Cloud API switch | Live-verified two-way |
| **Groq Inference API** | `https://api.groq.com/openai/v1` | Low-latency structured tool calling with `429` backoff + model fallback | Live-verified |

---

## 10. Screenshots and Product Walkthrough

| Route | Purpose | Highlights |
| :--- | :--- | :--- |
| [`/`](https://veyra-web-production-00c736eb.up.railway.app) | Editorial Landing Page | Perforated receipt-card system (`#F5F4EE` / `#0A0B0A` / `#D7FF32`), product overview, and direct entry into `/connect`. |
| [`/connect`](https://veyra-web-production-00c736eb.up.railway.app/connect) | 3-Step Owner Onboarding | Register/login (with optional WhatsApp number), create isolated business workspace, and provision a dedicated Celo Altana smart wallet. |
| [`/dashboard`](https://veyra-web-production-00c736eb.up.railway.app/dashboard) | Main Business Console | 6 tabs: **Overview**, **Receivables** (form + CSV import + payment links), **Collections** (Autonomous Sweep, Owner Approvals, Debtor WhatsApp Feed), **Treasury** (on-chain vs. ledger balances, FX swaps, multi-asset supplier payouts with gas-safe `MAX`, CeloScan session proofs), **Outlook** (forecasts, obligations, affordability check), and **Settings** (collapsible policy guardrails, Daily Payout Caps, Owner WhatsApp Number, workspace switcher, agent pause/resume) + auto-dismissing floating toasts. |
| [`/dashboard/chat`](https://veyra-web-production-00c736eb.up.railway.app/dashboard/chat) | Dedicated Veyra Assistant | Full-page conversational UI with hummingbird mascot empty state, quick prompts, live tool execution, and persistent DB chat history. |
| [`/pay/[reference]`](https://veyra-web-production-00c736eb.up.railway.app/pay/VEY-MYMBXOM6FU) | Public Debtor Checkout | Fixed-amount receipt slip, live **`cNGN` \| `USD₮`** payment switcher, one-click wallet send with ERC-8021 attribution, auto-polling on-chain confirmation, and CeloScan proof link. |
| [`/privacy`](https://veyra-web-production-00c736eb.up.railway.app/privacy) | Privacy Policy | Meta-compliant privacy & WhatsApp Cloud API data handling policy ready for Meta Live Mode. |

### Live Production Screenshots

**1. Business Overview (Verified Celo Treasury, Unpaid Receivables & Explainable Priorities)**
![Veyra Dashboard Overview](docs/screenshots/overview.png)

**2. Treasury (Altana Smart Wallet, Textile FX Live Quote, Scoped Permissions & Multi-Asset Payouts)**
![Veyra Treasury Console](docs/screenshots/treasury.png)

**3. Collections (Policy-Checked WhatsApp Sweep, Owner Approvals & Live Debtor Conversations)**
![Veyra Collections & Owner Approvals](docs/screenshots/collections.png)

**4. Public Settled Checkout Proof Slip (`1.50 USD₮` Verified on Celo Mainnet)**
![Veyra Settled Celo Checkout](docs/screenshots/checkout-proof.png)

---

## 11. Getting Started (Local Development)

### Prerequisites
- **Node.js `20.x+`** and `npm`
- **PostgreSQL `15+`** (local or hosted)
- **Groq API Key** (for live agent chat & debtor intent classification)
- *(Optional)* Meta WhatsApp Cloud API credentials for live WhatsApp webhooks

### Installation
```bash
git clone https://github.com/OpeyemiMoses/veyra.git
cd veyra
npm install
cd web && npm install && cd ..
```

### Environment Configuration
Copy the templates and fill in your credentials (never commit `.env` or `.env.local`):
```bash
cp .env.example .env
cp web/.env.local.example web/.env.local   # or set NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
```

Key backend variables (see [`.env.example`](.env.example)):
- `DATABASE_URL`: PostgreSQL connection string
- `AUTH_SESSION_SECRET` & `SESSION_KEY_ENCRYPTION_SECRET`: random 32+ character secrets
- `GROQ_API_KEY` & `GROQ_MODEL` (`openai/gpt-oss-120b`)
- `CELO_CHAIN_ID=42220`, `CELO_RPC_URL=https://forno.celo.org`, `ALTANA_CHAIN=celo`
- `ERC8021_BUILDER_CODE=celo_c871b50d856a`, `ERC8004_AGENT_ID=10237`
- `COLLECTION_SWEEP_INTERVAL_MINUTES=60` (set `> 0` to enable periodic background collection sweeps across active workspaces; `0` disables background polling)
- `WHATSAPP_PROVIDER=baileys` (or `meta`), `WHATSAPP_ADMIN_BUSINESS_ID` (locks Settings QR/Relink controls to the platform operator), plus optional Meta credentials (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_REMINDER_TEMPLATE_NAME`)

Key frontend variables (`web/.env.local`):
- `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001`
- `NEXT_PUBLIC_ERC8021_BUILDER_CODE=celo_c871b50d856a`

### Database Setup
```bash
npm run db:migrate
```

### Running Locally
```bash
# Terminal 1: Backend API (http://localhost:3001)
npm run dev

# Terminal 2: Frontend Web (http://localhost:3000)
cd web && npm run dev
```

### Production Build & Live Verification
```bash
npm run build                  # Compile backend TypeScript (tsc)
cd web && npm run build && cd ..   # Build Next.js 15 production bundle
npm run verify:live            # Probe live Celo, Textile FX v2, Altana & Postgres
npm test                       # Run full 12-test Vitest suite (zero mocks)
```

---

## 12. Live Deployment and Infrastructure

Veyra runs in production on **Railway** across three managed services:

| Service | Runtime | Live URL / Role |
| :--- | :--- | :--- |
| **`veyra-web`** | Next.js 15 (`web/`, `--path-as-root`) | https://veyra-web-production-00c736eb.up.railway.app |
| **`veyra-api`** | Node 20 + Hono (`dist/index.js`) | https://veyra-api-production-178c1818.up.railway.app |
| **`Postgres`** | Managed PostgreSQL | Private internal Railway network backing all 28 tables |

---

## 13. Security and Trust

- **Authentication & Sessions:** Salted `scrypt` password hashes with timing-safe verification and SHA-256-indexed opaque bearer sessions (`src/lib/crypto.ts`, `src/middleware/auth.middleware.ts`).
- **Canonical Operator Identity (`ERC-8004 #10237`):** Every business workspace automatically binds via `business_agent_instances` to Veyra's canonical on-chain operator identity `#10237` (customer Altana clients set `agentIdentity: false` so duplicate NFTs are never minted) while keeping isolated `1 Business = 1 Wallet` non-custodial custody and automatic `celo_c871b50d856a` ERC-8021 tagging on all transactions.
- **Strict Tenant Isolation:** Every database query and API handler validates membership in `business_members` and filters strictly by `business_id` (verified by cross-tenant isolation tests in `tests/integration.live.test.ts`).
- **Non-Custodial Key Architecture:** The server never stores owner admin private keys. Generated Altana session private keys are encrypted at rest with **AES-256-GCM** (`src/lib/crypto.ts`) and can only act within on-chain contract allowlists, spend caps, and expiry windows.
- **Fail-Closed Execution:** Before any treasury conversion executes, Veyra queries Celo Mainnet via `accountHasKey` + `getKey` to verify the session is still live and unrevoked. Revoked or expired keys fail closed with `403 POLICY_BLOCKED`.
- **On-Chain Payment Integrity:** Never credits a receivable on chat text or screenshots. Independently parses Celo `Transfer` event logs matching contract, recipient wallet, confirmations, and `UNIQUE (chain_id, tx_hash, log_index)` replay protection.
- **Webhook & Prompt-Injection Defense:** Meta webhooks are authenticated via `X-Hub-Signature-256` HMAC-SHA256 and deduplicated via `webhook_events`. Debtor messages are explicitly sandboxed as untrusted data (`UNTRUSTED_DEBTOR_MESSAGE`) before intent classification; `STOP` opt-outs are enforced deterministically before the LLM is even invoked.
- **Emergency Controls:** Instant agent pause/resume (`POST /agent/pause|resume`), global kill switches (`TREASURY_CONVERSIONS_ENABLED`, `OUTBOUND_MESSAGING_ENABLED`), and 1-tx on-chain Altana session revocation.

---

## 14. Testing and Verification

Verified against the live production stack with **zero mocks**:

| Check | Command | Result |
| :--- | :--- | :--- |
| **Deterministic BigInt Money Unit Tests** | `tests/money.test.ts` | **3 / 3 passed** |
| **Policy Guardrails & Escalation Unit Tests** | `tests/policy.test.ts` | **3 / 3 passed** |
| **PostgreSQL Date Serialization Tests** | `tests/date.test.ts` | **2 / 2 passed** |
| **Live End-to-End Integration Suite** (Celo RPC, Altana wallet provisioning, Textile FX v2 quote, tenant isolation, Groq tool execution, Meta HMAC verification) | `tests/integration.live.test.ts` | **6 / 6 passed** |
| **Total Vitest Suite** | `npm test` | **14 / 14 passed (100%)** |
| **Backend Type Check & Build** | `npm run build` | **0 errors** |
| **Frontend Next.js 15 Build & Lint** | `cd web && npm run build` | **0 errors** |
| **Celo Mainnet End-to-End Money Loop** | Checkout → Grant → Bi-directional Swaps (`USD₮ ↔ cNGN`) → Revoke → ERC-8021 Verification | **Verified live (`0` ledger drift)** |
| **Two-Phone Live WhatsApp Collections** | Outreach → Instalment → Discount Rejection → Payment Claim Guard → Dispute Pause/Resolution | **Verified live (`13` real WhatsApp msgs)** |

---

## 15. Roadmap

### Completed
- Multi-business owner auth, workspace isolation, and dedicated counterfactual Altana smart wallets (`1 Business = 1 Wallet`).
- Celo Mainnet ERC-8004 Agent Identity registration (`#10237`) automatically bound to every created business workspace (`business_agent_instances`), plus automatic ERC-8021 attribution (`celo_c871b50d856a`) across backend Altana executions & frontend checkout.
- Multi-owner E.164 phone normalization, collapsible Settings cards (`Owner WhatsApp Number`, `Collection & Treasury Policy Guardrails`, and `Daily Payout Caps`), and outbound-recency-aware debtor reply routing.
- Fixed-amount Celo checkout (`/pay/[reference]`) with live `cNGN | USD₮` currency switcher, auto-polling confirmation, and replay-proof on-chain verification.
- Scoped Altana session grant, Celo KeyStore 7-day registration (`0x54253d31...`), live bi-directional Textile FX v2 swaps (`USD₮ ↔ cNGN`), and 1-tx on-chain revocation with fail-closed proof.
- Multi-asset policy-capped external supplier/merchant payouts (`cNGN`, `USD₮`, and native `CELO`) with inline gas-safe **`MAX`** button, Settings-configurable 24h daily payout caps, and verified live Celo Mainnet payouts to three independent local merchants: **Victor's Tattoo** (`275.00 cNGN`), **Josh Hair Saloon** (`175.00 cNGN`), and **Grace Nails** (`175.00 cNGN`, `625.00 cNGN` total across 7 live ERC-8021 tagged payouts, `0` drift).
- Full two-way live WhatsApp messaging (`+234 812 532 5054` via `@whiskeysockets/baileys` with PostgreSQL session persistence + optional Meta Cloud API mode), autonomous & scheduled background collection sweeps (`COLLECTION_SWEEP_INTERVAL_MINUTES`), Owner Approvals queue with outbound decision replies, owner-verified off-chain bank/cash settlement modal, persistent `/dashboard/chat`, official Veyra SVG favicon & Chat FAB, cash-flow Outlook, obligations, and affordability checks.
- Published `@altananetwork/sdk` production engineering review ([Issue `#197`](https://github.com/altananetwork/altana-sdk/issues/197)).

### Future Expansion (Post-Hackathon)
- Additional regional Celo stablecoin corridors beyond `cNGN ↔ USD₮`.
- Optional Textile FX Partner API Key integration for zero-prompt automated post-collection conversion.
- Optional enterprise Meta Business Cloud API number alongside the live Multi-Device WhatsApp transport.

---

## 16. Operational Notes and Safety Guardrails

- **Production Network & Safety Scope:** Live on Celo Mainnet (`42220`) for `cNGN` and `USD₮` receivables/swaps and `cNGN`, `USD₮`, and native `CELO` payouts. External payouts require an active owner-authorized Altana session key, block self-transfers, reserve gas (`0.08 CELO` server-side / `0.15 CELO` on UI `MAX`), and enforce owner-configured Settings daily payout caps.
- **Keyless Textile FX Session Proof:** Works keyless out of the box via EIP-712 `TakerControl` wallet signature (~12h session) for firm swaps, with indicative quotes available at all times and optional `TEXTILE_FX_API_KEY` support for partner deployments.
- **Groq Free-Tier TPM Limits:** Automatic retry-after backoff and fallback from `openai/gpt-oss-120b` to `openai/gpt-oss-20b` mitigate 8,000 TPM bursts, though heavy concurrent chat sessions may experience brief retry latency.

---

## 17. API and Developer Documentation

Base URL: `https://veyra-api-production-178c1818.up.railway.app/api/v1`  
Authenticated routes accept `Authorization: Bearer <token>`.

| Group | Endpoints |
| :--- | :--- |
| **Health** | `GET /health`, `GET /health/live-integrations` |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/whatsapp-phone` |
| **Businesses & Policies** | `POST/GET /businesses`, `GET/PATCH /businesses/:id`, `POST /businesses/:id/switch`, `GET/PATCH /businesses/:id/policies/:policyType`, `POST /businesses/:id/agent/pause\|resume`, `GET /businesses/:id/activity` |
| **Altana Wallet & Permissions** | `POST /businesses/:id/wallet/provision`, `GET /businesses/:id/wallet`, `GET /businesses/:id/wallet/permissions`, `POST /businesses/:id/wallet/permissions/prepare`, `POST /businesses/:id/wallet/permissions/:permId/confirm`, `POST /businesses/:id/wallet/permissions/:permId/revoke` |
| **Receivables & Collections** | `POST/GET /businesses/:id/receivables`, `POST .../receivables/drafts`, `POST .../receivables/import/preview\|commit`, `POST .../receivables/:recId/collection-actions`, `POST .../collections/sweep`, `GET .../collections`, `GET .../messages`, `GET/POST .../approvals` |
| **Payments & Checkout** | `POST /businesses/:id/payment-requests`, `GET /payment-requests/:publicReference` *(public)*, `POST /payment-requests/:publicReference/submit` *(public)*, `GET /businesses/:id/payments` |
| **Treasury, FX & Payouts** | `GET /businesses/:id/treasury`, `GET .../treasury/fx-levels`, `POST .../treasury/conversions/quote`, `POST .../treasury/conversions/execute`, `GET .../treasury/conversions`, `POST .../treasury/payout`, `GET .../treasury/payouts` |
| **Intelligence** | `GET /businesses/:id/forecast`, `GET .../briefing`, `GET .../priority`, `GET/POST .../obligations`, `POST .../affordability-check` |
| **Agent Chat & Webhooks** | `POST /businesses/:id/agent/chat`, `GET/DELETE .../agent/history`, `GET .../agent/status`, `GET/POST /webhooks/whatsapp` |

Example health check:
```bash
curl -s https://veyra-api-production-178c1818.up.railway.app/api/v1/health | jq
```

---

## 18. Contributing

### Repository Structure
```text
veyra/
├── src/
│   ├── app.ts                 # Hono app assembly & error handling
│   ├── config/                # Env schema & Celo asset registry
│   ├── db/                    # PostgreSQL pool & 28-table migration (001_init.sql)
│   ├── integrations/          # Live clients: altana, celo, llm (groq), textile, whatsapp
│   ├── lib/                   # BigInt money math, AES-256-GCM crypto, errors
│   ├── middleware/            # Auth & business-level RBAC
│   ├── routes/                # REST & WhatsApp webhook endpoints
│   ├── scripts/               # ERC-8004 registration & live integration verifier
│   └── services/              # Core deterministic domain services
├── tests/                     # Vitest unit & zero-mock live integration tests
└── web/                       # Next.js 15 frontend (App Router, Tailwind, ERC-8021 checkout)
```

### Guidelines & Community Standards
Please review our community and security documents before contributing:
- [Contributing Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Bug Report Template](.github/ISSUE_TEMPLATE/bug_report.md) · [Feature Request Template](.github/ISSUE_TEMPLATE/feature_request.md) · [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md)

Quick checklist:
1. Branch from `main` using descriptive names (`feat/...`, `fix/...`).
2. Maintain strict zero-mocks discipline and BigInt-only money math (`src/lib/money.ts`).
3. Verify `npm run build`, `cd web && npm run build`, and `npm test` before opening a pull request.
4. Never commit `.env`, `.env.local`, private keys, or credentials.

---

## 19. License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for full details. Copyright (c) 2026 Opeyemi Moses (Veyra).

---

## 20. Contact and Community

- **GitHub Repository:** https://github.com/OpeyemiMoses/veyra
- **Live Application:** https://veyra-web-production-00c736eb.up.railway.app
- **CeloScan Agent Wallet:** https://celoscan.io/address/0x5AFFDeC852B5015d0714601c1aa71E35917cc844
- **ERC-8004 Agent Identity:** `#10237` on Celo Mainnet (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`)
