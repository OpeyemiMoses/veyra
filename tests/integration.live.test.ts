import 'dotenv/config';
import crypto from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';
import { verifyMetaWebhookSignature } from '../src/lib/crypto.js';

const app = createApp();
const createdUserIds: string[] = [];
const createdBusinessIds: string[] = [];

afterAll(async () => {
  for (const id of createdBusinessIds) {
    await query('DELETE FROM businesses WHERE id = $1', [id]).catch(() => {});
  }
  for (const id of createdUserIds) {
    await query('DELETE FROM users WHERE id = $1', [id]).catch(() => {});
  }
  await closePool();
});

describe('Live End-to-End Backend Integration Tests (Zero Mocks)', () => {
  let tokenA = '';
  let tokenB = '';
  let businessAId = '';
  let businessBId = '';
  let receivableAId = '';
  let paymentRefA = '';

  it('verifies live health and real Celo + Textile FX v2 + Altana integrations', async () => {
    const res = await app.request('/api/v1/health/live-integrations');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      celo: { chainId: number };
      textileFx: { status: string };
      altana: { chainId: number; feeCurrencies: Array<{ symbol: string }> };
    };
    expect(body.celo.chainId).toBe(42220);
    expect(body.textileFx.status).toBe('ok');
    expect(body.altana.chainId).toBe(42220);
    expect(body.altana.feeCurrencies.some((c) => c.symbol === 'USD₮')).toBe(true);
  }, 20_000);

  it('registers two isolated owners, creates isolated businesses, and enforces strict tenant isolation', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `owner-a-${suffix}@veyra.test`,
        password: 'StrongPassword123!',
        displayName: 'Owner Alpha',
        whatsappPhone: `+234801${Math.floor(1000000 + Math.random() * 8999999)}`,
      }),
    });
    expect(regA.status).toBe(201);
    const dataA = (await regA.json()) as { user: { id: string }; token: string };
    tokenA = dataA.token;
    createdUserIds.push(dataA.user.id);

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `owner-b-${suffix}@veyra.test`,
        password: 'StrongPassword123!',
        displayName: 'Owner Beta',
      }),
    });
    expect(regB.status).toBe(201);
    const dataB = (await regB.json()) as { user: { id: string }; token: string };
    tokenB = dataB.token;
    createdUserIds.push(dataB.user.id);

    const bizA = await app.request('/api/v1/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: `Alpha Supplies ${suffix}`,
        operatingDenomination: 'NGN',
      }),
    });
    expect(bizA.status).toBe(201);
    businessAId = ((await bizA.json()) as { business: { id: string } }).business.id;
    createdBusinessIds.push(businessAId);

    const bizB = await app.request('/api/v1/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        name: `Beta Logistics ${suffix}`,
        operatingDenomination: 'USD',
      }),
    });
    expect(bizB.status).toBe(201);
    businessBId = ((await bizB.json()) as { business: { id: string } }).business.id;
    createdBusinessIds.push(businessBId);

    // Cross-tenant access attempt MUST fail with 403 Forbidden
    const crossRead = await app.request(`/api/v1/businesses/${businessAId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(crossRead.status).toBe(403);

    const crossRecv = await app.request(`/api/v1/businesses/${businessBId}/receivables`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(crossRecv.status).toBe(403);
  }, 20_000);

  it('provisions a dedicated Altana wallet on Celo, creates receivable + CSV preview + fixed payment link', async () => {
    const prov = await app.request(`/api/v1/businesses/${businessAId}/wallet/provision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({}),
    });
    expect(prov.status).toBe(201);
    const provData = (await prov.json()) as { wallet: { wallet_address: string } };
    expect(provData.wallet.wallet_address).toMatch(/^0x[a-fA-F0-9]{40}$/);

    // Create canonical receivable
    const recvRes = await app.request(`/api/v1/businesses/${businessAId}/receivables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        debtorName: 'Brightline Stores',
        amount: '250000',
        denomination: 'NGN',
        dueDate: '2026-12-10',
        preferredSettlementAsset: 'cNGN',
        contactChannel: 'whatsapp',
        contactValue: '+2348091234567',
        description: 'Equipment supplied',
      }),
    });
    expect(recvRes.status).toBe(201);
    receivableAId = ((await recvRes.json()) as { receivable: { id: string } }).receivable.id;

    // CSV preview flags duplicates and invalid rows without silently dropping them
    const csvRes = await app.request(`/api/v1/businesses/${businessAId}/receivables/import/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        csv: [
          'debtor_name,amount,denomination,due_date,contact_channel,contact_value,description',
          'Brightline Stores,250000,NGN,2026-12-10,whatsapp,+2348091234567,Duplicate test',
          'Missing Date Co,100000,NGN,,whatsapp,+2348099999999,Invalid row',
          'New Client Ltd,150000,NGN,2026-12-20,whatsapp,+2348098888888,Valid row',
        ].join('\n'),
      }),
    });
    expect(csvRes.status).toBe(200);
    const csvData = (await csvRes.json()) as {
      validCount: number;
      invalidCount: number;
      duplicateCount: number;
    };
    expect(csvData.validCount).toBe(1);
    expect(csvData.invalidCount).toBe(1);
    expect(csvData.duplicateCount).toBe(1);

    // Fixed-amount Celo cNGN payment request + minimal public checkout payload
    const prRes = await app.request(`/api/v1/businesses/${businessAId}/payment-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ receivableId: receivableAId }),
    });
    expect(prRes.status).toBe(201);
    const prData = (await prRes.json()) as {
      paymentRequest: { reference: string; token_symbol: string; token_amount_formatted: string };
    };
    paymentRefA = prData.paymentRequest.reference;
    expect(prData.paymentRequest.token_symbol).toBe('cNGN');
    expect(prData.paymentRequest.token_amount_formatted).toBe('250000.000000');

    const publicRes = await app.request(`/api/v1/payment-requests/${paymentRefA}`);
    expect(publicRes.status).toBe(200);
    const publicData = (await publicRes.json()) as {
      checkout: { recipientWallet: string; tokenSymbol: string; chainId: number };
    };
    expect(publicData.checkout.recipientWallet).toBe(provData.wallet.wallet_address);
    expect(publicData.checkout.chainId).toBe(42220);
  }, 25_000);

  it('fetches live Celo treasury balances and live Textile FX v2 indicative conversion quote', async () => {
    const treasuryRes = await app.request(`/api/v1/businesses/${businessAId}/treasury`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(treasuryRes.status).toBe(200);

    const quoteRes = await app.request(
      `/api/v1/businesses/${businessAId}/treasury/conversions/quote`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({
          sourceAsset: 'USDT',
          destinationAsset: 'cNGN',
          sourceAmountDecimal: '5',
          firm: false,
        }),
      },
    );
    expect(quoteRes.status).toBe(200);
    const quoteData = (await quoteRes.json()) as {
      mode: string;
      estimatedOutputRaw: string;
    };
    expect(quoteData.mode).toBe('indicative_preview');
    expect(BigInt(quoteData.estimatedOutputRaw)).toBeGreaterThan(0n);
  }, 20_000);

  it('runs live Groq Owner Agent chat with real tool execution (list_receivables)', async () => {
    const chatRes = await app.request(`/api/v1/businesses/${businessAId}/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        message: 'Who owes us money right now and how much?',
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatData = (await chatRes.json()) as {
      reply: string;
      toolsExecuted: Array<{ name: string }>;
    };
    expect(chatData.reply).toContain('Brightline');
    expect(chatData.toolsExecuted.length).toBeGreaterThan(0);
  }, 30_000);

  it('validates Meta WhatsApp HMAC-SHA256 signature helper and refuses unconfigured WhatsApp outbound sends (zero mocks)', async () => {
    const sampleBody = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
    const secret = 'test_meta_app_secret';
    const validSig = 'sha256=' + crypto.createHmac('sha256', secret).update(sampleBody).digest('hex');
    expect(verifyMetaWebhookSignature(sampleBody, validSig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(sampleBody, 'sha256=deadbeef', secret)).toBe(false);

    // Outbound WhatsApp reminder MUST fail cleanly (403 quiet hours, 502 Meta test-number restriction when configured, or 503 unconfigured) — never fake 200 delivery
    const sendRes = await app.request(
      `/api/v1/businesses/${businessAId}/receivables/${receivableAId}/collection-actions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({}),
      },
    );
    expect([403, 502, 503]).toContain(sendRes.status);
  }, 15_000);
});
