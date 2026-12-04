import type { Address, Hex } from 'viem';
import { getEnv } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';

export interface TextileLevel {
  sellAmount: string;
  buyAmount: string;
}

export interface TextilePairLevels {
  sellToken: Address;
  buyToken: Address;
  sellDecimals: number;
  buyDecimals: number;
  minSellAmount: string;
  maxSellAmount: string;
  levels: TextileLevel[];
}

export interface TextileLevelsResponse {
  data: {
    chainId: number;
    asOf: string;
    pairs: TextilePairLevels[];
  };
}

export interface TextilePreviewResponse {
  data: {
    status: string;
    sellAmount: string;
    buyAmount: string;
    feeAmount: string;
    takerPays: string;
    rateRay: string;
    availableSellAmount: string;
  };
}

export interface TextileRfqTransactionPayload {
  to: Address;
  data: Hex;
  value?: string;
}

export interface TextileFirmQuoteResponse {
  claimToken?: string;
  data: {
    id?: string;
    rfqId?: string;
    status: string;
    claimToken?: string;
    sellToken?: Address;
    buyToken?: Address;
    sellAmount?: string;
    buyAmount?: string;
    feeAmount?: string;
    rateRay?: string;
    expiresAt?: string;
    expiry?: number;
    quote?: {
      sellAmount?: string;
      buyAmount?: string;
      feeAmount?: string;
      rateRay?: string;
      expiresAt?: string;
      reactor?: Address;
      spender?: Address;
    };
    transactions?: {
      approval?: TextileRfqTransactionPayload;
      approve?: TextileRfqTransactionPayload;
      swap?: TextileRfqTransactionPayload;
    };
    tx?: TextileRfqTransactionPayload;
    calldata?: Hex;
    to?: Address;
    [key: string]: unknown;
  };
}

export class TextileFxClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly includeAttribution: boolean;

  constructor() {
    const env = getEnv();
    this.baseUrl = env.TEXTILE_FX_BASE_URL.replace(/\/+$/, '');
    this.apiKey = env.TEXTILE_FX_API_KEY;
    this.includeAttribution = env.TEXTILE_INCLUDE_ATTRIBUTION;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extra,
    };
    if (this.apiKey) {
      h['Authorization'] = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async health(): Promise<{ status: string; venue?: string; engineHeldSecs?: number }> {
    const res = await fetch(`${this.baseUrl}/health`, { headers: this.headers() });
    if (!res.ok) {
      throw new AppError('TEXTILE_FX_UNAVAILABLE', `Textile FX health check failed (${res.status})`, 502);
    }
    return (await res.json()) as { status: string; venue?: string; engineHeldSecs?: number };
  }

  async getLevels(chainId?: number): Promise<TextileLevelsResponse> {
    const cid = chainId ?? getEnv().CELO_CHAIN_ID;
    const res = await fetch(`${this.baseUrl}/rfq/levels?chainId=${cid}`, {
      headers: this.headers(),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new AppError(
        'TEXTILE_FX_ERROR',
        `Textile FX /rfq/levels failed (${res.status})`,
        502,
        body,
      );
    }
    return body as TextileLevelsResponse;
  }

  async previewQuote(params: {
    chainId?: number;
    sellToken: Address;
    buyToken: Address;
    sellAmount?: string;
    buyAmount?: string;
  }): Promise<TextilePreviewResponse> {
    if (!params.sellAmount && !params.buyAmount) {
      throw new AppError('VALIDATION_ERROR', 'Either sellAmount or buyAmount is required for Textile preview', 400);
    }
    const cid = params.chainId ?? getEnv().CELO_CHAIN_ID;
    const res = await fetch(`${this.baseUrl}/rfq/preview`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        chainId: cid,
        sellToken: params.sellToken,
        buyToken: params.buyToken,
        ...(params.sellAmount ? { sellAmount: params.sellAmount } : {}),
        ...(params.buyAmount ? { buyAmount: params.buyAmount } : {}),
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new AppError(
        'TEXTILE_FX_PREVIEW_ERROR',
        `Textile FX /rfq/preview failed (${res.status})`,
        502,
        body,
      );
    }
    return body as TextilePreviewResponse;
  }

  /**
   * Request a firm, time-bound RFQ quote from Textile FX v2.
   * Uses Partner API Key (Bearer) when configured; otherwise requires `takerProof`.
   * Sets `includeAttribution: true` so swap calldata carries ERC-8021 attribution bytes.
   */
  async requestFirmQuote(params: {
    chainId?: number;
    sellToken: Address;
    buyToken: Address;
    sellAmount?: string;
    buyAmount?: string;
    taker: Address;
    takerProof?: Record<string, unknown>;
    includeAttribution?: boolean;
  }): Promise<TextileFirmQuoteResponse> {
    const cid = params.chainId ?? getEnv().CELO_CHAIN_ID;
    const payload: Record<string, unknown> = {
      chainId: cid,
      sellToken: params.sellToken,
      buyToken: params.buyToken,
      taker: params.taker,
      includeAttribution: params.includeAttribution ?? this.includeAttribution,
    };
    if (params.sellAmount) payload.sellAmount = params.sellAmount;
    if (params.buyAmount) payload.buyAmount = params.buyAmount;
    if (!this.apiKey && params.takerProof) payload.takerProof = params.takerProof;

    const res = await fetch(`${this.baseUrl}/rfq/request`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload),
    });
    const headerClaim = res.headers.get('x-rfq-claim') ?? undefined;
    const body = (await res.json()) as TextileFirmQuoteResponse;
    if (!res.ok) {
      if (res.status === 401) {
        throw new AppError(
          'TEXTILE_FX_AUTH_REQUIRED',
          'Textile FX needs a fresh wallet confirmation (or Partner API Key) to lock a firm conversion quote right now.',
          401,
          body,
        );
      }
      throw new AppError(
        'TEXTILE_FX_QUOTE_ERROR',
        `Textile FX /rfq/request failed (${res.status})`,
        502,
        body,
      );
    }
    const claimToken = headerClaim ?? body.data?.claimToken;
    return { ...body, claimToken };
  }

  async prepareExecute(
    rfqId: string,
    claimToken?: string,
  ): Promise<TextileFirmQuoteResponse> {
    const res = await fetch(`${this.baseUrl}/rfq/execute`, {
      method: 'POST',
      headers: this.headers(claimToken ? { 'X-Rfq-Claim': claimToken } : undefined),
      body: JSON.stringify({
        rfqId,
        includeAttribution: this.includeAttribution,
      }),
    });
    const body = (await res.json()) as TextileFirmQuoteResponse;
    if (!res.ok) {
      throw new AppError(
        'TEXTILE_FX_EXECUTE_ERROR',
        `Textile FX /rfq/execute failed (${res.status})`,
        502,
        body,
      );
    }
    return body;
  }

  async submitTxHash(
    rfqId: string,
    txHash: Hex,
    claimToken?: string,
  ): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/rfq/submit`, {
      method: 'POST',
      headers: this.headers(claimToken ? { 'X-Rfq-Claim': claimToken } : undefined),
      body: JSON.stringify({ rfqId, txHash }),
    });
    const body = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new AppError(
        'TEXTILE_FX_SUBMIT_ERROR',
        `Textile FX /rfq/submit failed (${res.status})`,
        502,
        body,
      );
    }
    return body;
  }

  async getStatus(rfqId: string, claimToken?: string): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/rfq/${encodeURIComponent(rfqId)}`, {
      headers: this.headers(claimToken ? { 'X-Rfq-Claim': claimToken } : undefined),
    });
    const body = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new AppError(
        'TEXTILE_FX_STATUS_ERROR',
        `Textile FX /rfq/${rfqId} failed (${res.status})`,
        502,
        body,
      );
    }
    return body;
  }
}

export const textileFxClient = new TextileFxClient();
