## Summary
Describe what this pull request changes and why.

## Related Issues
Closes #

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Documentation / community standards
- [ ] Refactor / performance improvement

## Verification Checklist
- [ ] `npm run build` (backend TypeScript) passes with 0 errors
- [ ] `cd web && npm run build` (Next.js frontend) passes with 0 errors
- [ ] `npm test` passes (zero mocks for external integrations)
- [ ] No floating-point math introduced for financial amounts (`src/lib/money.ts` BigInt used)
- [ ] Tenant isolation (`business_id`) preserved on all queries and routes
- [ ] ERC-8021 attribution (`celo_c871b50d856a`) preserved on any on-chain transaction paths
- [ ] No secrets, `.env` files, or private keys committed

## Live / On-Chain Evidence (if applicable)
- CeloScan Tx Hash(es):
- Screenshots / Notes:
