import { getEnv } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import type { LlmCompletionResult, LlmMessage, LlmProvider, LlmToolCall, LlmToolDefinition } from './provider.js';

function parseRetryDelayMs(message: string | undefined, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs > 0) return Math.min(Math.ceil(secs * 1000) + 150, 3500);
  }
  if (message) {
    const msMatch = message.match(/try again in\s+(\d+(?:\.\d+)?)ms/i);
    if (msMatch) return Math.min(Math.ceil(Number(msMatch[1])) + 200, 3500);
    const sMatch = message.match(/try again in\s+(\d+(?:\.\d+)?)s/i);
    if (sMatch) return Math.min(Math.ceil(Number(sMatch[1]) * 1000) + 200, 3500);
  }
  return 1200;
}

export class GroqLlmProvider implements LlmProvider {
  public readonly name = 'groq';

  async chat(params: {
    messages: LlmMessage[];
    tools?: LlmToolDefinition[];
    temperature?: number;
    maxTokens?: number;
    responseFormatJson?: boolean;
  }): Promise<LlmCompletionResult> {
    const env = getEnv();
    const fallbackModel = env.GROQ_MODEL === 'openai/gpt-oss-20b' ? 'qwen/qwen3.8-27b' : 'openai/gpt-oss-20b';
    const attempts: Array<{ model: string; waitBeforeMs: number }> = [
      { model: env.GROQ_MODEL, waitBeforeMs: 0 },
      { model: env.GROQ_MODEL, waitBeforeMs: -1 }, // dynamic retry delay from 429 response
      { model: fallbackModel, waitBeforeMs: 250 },
    ];

    let lastStatus = 502;
    let lastData: unknown = null;
    let lastErrorMsg = 'Unexpected response';
    let dynamicWaitMs = 1200;

    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i]!;
      const waitMs = attempt.waitBeforeMs === -1 ? dynamicWaitMs : attempt.waitBeforeMs;
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }

      const payload: Record<string, unknown> = {
        model: attempt.model,
        messages: params.messages,
        temperature: params.temperature ?? 0.1,
        max_tokens: params.maxTokens ?? 1024,
        ...(attempt.model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
      };

      if (params.tools && params.tools.length > 0) {
        payload.tools = params.tools;
        payload.tool_choice = 'auto';
      }
      if (params.responseFormatJson) {
        payload.response_format = { type: 'json_object' };
      }

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: LlmToolCall[];
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
        error?: { message?: string; code?: string };
      };

      if (res.ok && data.choices?.[0]?.message) {
        const msg = data.choices[0].message;
        return {
          content: msg.content ?? null,
          toolCalls: msg.tool_calls ?? [],
          model: data.model ?? attempt.model,
          usage: data.usage
            ? {
                promptTokens: data.usage.prompt_tokens,
                completionTokens: data.usage.completion_tokens,
                totalTokens: data.usage.total_tokens,
              }
            : undefined,
        };
      }

      lastStatus = res.status;
      lastData = data;
      lastErrorMsg = data.error?.message ?? 'Unexpected response';

      if (res.status === 429 && i < attempts.length - 1) {
        dynamicWaitMs = parseRetryDelayMs(data.error?.message, res.headers.get('retry-after'));
        continue;
      }
      break;
    }

    throw new AppError(
      'LLM_PROVIDER_ERROR',
      `Groq API error (${lastStatus}): ${lastErrorMsg}`,
      502,
      lastData,
    );
  }
}

export const llmProvider: LlmProvider = new GroqLlmProvider();
