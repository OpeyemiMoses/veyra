import 'dotenv/config';
import type { Hex } from 'viem';
import { getEnv } from '../config/env.js';
import { registerErc8004IdentityOnChain } from '../integrations/altana/client.js';
import { closePool, query } from '../db/pool.js';

async function main() {
  const env = getEnv();
  const privateKey = env.ERC8004_REGISTRAR_PRIVATE_KEY as Hex | undefined;
  if (!privateKey || !/^0x[a-fA-F0-9]{64}$/.test(privateKey)) {
    throw new Error(
      'Set ERC8004_REGISTRAR_PRIVATE_KEY (0x... 64-hex private key funded with a small amount of CELO on Celo Mainnet) in .env before running registration.',
    );
  }

  console.log('Registering Veyra ERC-8004 Agent Identity on Celo Mainnet...');
  const result = await registerErc8004IdentityOnChain({
    adminPrivateKey: privateKey,
    name: 'Veyra',
    description:
      'AI-powered business revenue recovery and treasury operator on Celo with owner-scoped Altana smart wallets and Textile FX v2 settlement.',
    endpointUrl: env.APP_BASE_URL,
  });

  await query(
    `INSERT INTO agent_identities (
      agent_type, erc8004_identifier, registry_address, chain_id,
      owner_wallet_address, agent_uri, registration_tx_hash, status
    )
    VALUES ('veyra_operator', $1, $2, $3, $4, $5, $6, 'active')
    ON CONFLICT (chain_id, registry_address, erc8004_identifier) DO NOTHING`,
    [
      result.agentId.toString(),
      result.registryAddress,
      result.chainId,
      result.walletAddress,
      result.agentUri,
      result.registrationTxHash ?? 'pending',
    ],
  );

  console.log('ERC-8004 Agent Registered Successfully!');
  console.log(JSON.stringify({ ...result, agentId: result.agentId.toString() }, null, 2));
  await closePool();
}

main().catch(async (err) => {
  console.error('ERC-8004 registration failed:', err);
  await closePool();
  process.exit(1);
});
