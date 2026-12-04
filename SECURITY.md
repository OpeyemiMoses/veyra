# Security Policy

## Supported Versions

Security updates are applied directly to the `main` branch and deployed to our live Railway production environment (`veyra-api` and `veyra-web`).

| Version / Branch | Supported |
| :--- | :--- |
| `main` (Production) | Yes |
| Older commits / forks | No |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

If you discover a vulnerability involving authentication, tenant isolation, wallet/session key handling, on-chain payment verification, webhook signature validation, or prompt injection against financial actions:

1. Open a **private GitHub Security Advisory** at:
   https://github.com/OpeyemiMoses/veyra/security/advisories/new
2. Include:
   - A clear description of the vulnerability and affected component/file path
   - Step-by-step reproduction instructions or proof of concept
   - Expected impact and any suggested remediation

We aim to acknowledge reports within **48 hours** and coordinate disclosure responsibly once a fix is verified and deployed.

---

## Veyra Security Architecture Summary

- **Non-Custodial Smart Accounts:** Each business operates an isolated Altana EIP-7702 smart account (`1 Business = 1 Wallet`). Veyra never stores owner admin private keys.
- **Scoped, 1-Tx-Revocable Session Keys:** Agent session private keys are encrypted at rest with **AES-256-GCM** (`src/lib/crypto.ts`), bounded on-chain by contract allowlists, daily spend caps, and expirations, and verified live on Celo (`accountHasKey` + `getKey`) before every execution.
- **Replay-Proof On-Chain Verification:** Payment verification checks ERC-20 `Transfer` logs directly against Celo Mainnet RPC, enforces confirmations, and blocks replays via `UNIQUE (chain_id, tx_hash, log_index)`.
- **Password & Webhook Security:** Passwords use salted `scrypt` hashes with timing-safe comparison; Meta WhatsApp webhooks verify `X-Hub-Signature-256` HMAC-SHA256 before processing and deduplicate via `webhook_events`.
- **Untrusted Debtor Isolation:** Inbound debtor messages are treated strictly as untrusted data (`UNTRUSTED_DEBTOR_MESSAGE`), cannot mutate invoice amounts or mark payments paid, and deterministic `STOP` opt-out checks run before LLM invocation.
