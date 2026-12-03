import 'dotenv/config';
import { closePool, query } from '../db/pool.js';
import { getCeloChainHealth, getOnChainTokenBalance } from '../integrations/celo/client.js';
import {
  createCounterfactualAltanaWallet,
  getAltanaFeeCurrencies,
  getErc8004OwnedCount,
} from '../integrations/altana/client.js';
import { textileFxClient } from '../integrations/textile/client.js';
import { llmProvider } from '../integrations/llm/groq.js';
import { getTokenConfig } from '../config/assets.js';
import { getEnv, isWhatsAppOutboundConfigured } from '../config/env.js';

async function main() {
  const env = getEnv();
  console.log('=== VEYRA LIVE INTEGRATION VERIFICATION (ZERO MOCKS) ===\n');

  // 1. PostgreSQL
  const dbNow = await query('SELECT NOW() AS now');
  console.log('[1] PostgreSQL (Railway): OK ->', dbNow.rows[0]?.now);

  // 2. Celo Mainnet RPC
  const celo = await getCeloChainHealth();
  console.log('[2] Celo Mainnet RPC: OK -> chainId=%d, block=%s', celo.chainId, celo.blockNumber.toString());

  // 3. Altana SDK (live Celo relay + counterfactual wallet)
  const fees = await getAltanaFeeCurrencies();
  const wallet = await createCounterfactualAltanaWallet();
  const [cngnBal, usdtBal] = await Promise.all([
    getOnChainTokenBalance(wallet.walletAddress, 'cNGN'),
    getOnChainTokenBalance(wallet.walletAddress, 'USDT'),
  ]);
  console.log('[3] Altana Celo Relay: OK -> feeCurrencies=%s', fees.currencies.map((c) => c.symbol).join(', '));
  console.log('    Counterfactual Business Wallet: %s (cNGN=%s, USDT=%s)', wallet.walletAddress, cngnBal.balanceFormatted, usdtBal.balanceFormatted);

  // 4. Textile FX v2 live Celo preview (USDT -> cNGN)
  const health = await textileFxClient.health();
  const preview = await textileFxClient.previewQuote({
    sellToken: getTokenConfig('USDT').contractAddress,
    buyToken: getTokenConfig('cNGN').contractAddress,
    sellAmount: '5000000', // 5.00 USDT
  });
  console.log(
    '[4] Textile FX v2 (Celo 42220): OK -> venue=%s | 5.00 USDT -> %s cNGN (fee=%s raw)',
    health.venue,
    (Number(preview.data.buyAmount) / 1e6).toFixed(2),
    preview.data.feeAmount,
  );

  // 5. ERC-8004 IdentityRegistry live read on Celo Mainnet
  const count = await getErc8004OwnedCount(wallet.walletAddress);
  console.log('[5] ERC-8004 Celo Mainnet Registry (%s): OK -> agentCount=%s', env.ERC8004_REGISTRY_ADDRESS, count.toString());

  // 6. Groq LLM live call
  const llmRes = await llmProvider.chat({
    messages: [
      { role: 'system', content: 'Reply with exactly: VEYRA_GROQ_OK' },
      { role: 'user', content: 'Ping' },
    ],
    maxTokens: 256,
  });
  console.log('[6] Groq LLM (%s): OK -> %s', llmRes.model, llmRes.content?.trim());

  // 7. WhatsApp Cloud API config status (honest check)
  console.log(
    '[7] WhatsApp Cloud API: %s',
    isWhatsAppOutboundConfigured(env)
      ? 'CONFIGURED (ready for live Meta send)'
      : 'NOT CONFIGURED YET (awaiting WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET)',
  );

  await closePool();
}

main().catch(async (err) => {
  console.error('Live verification failed:', err);
  await closePool();
  process.exit(1);
});
