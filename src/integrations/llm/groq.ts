import { getEnv } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import type { LlmCompletionResult, LlmMessage, LlmProvider, LlmToolCall, LlmToolDefinition } from './provider.js';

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
    const payload: Record<string, unknown> = {
      model: env.GROQ_MODEL,
      messages: params.messages,
      temperature: params.temperature ?? 0.1,
      max_tokens: params.maxTokens ?? 2048,
      ...(env.GROQ_MODEL.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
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

    if (!res.ok || !data.choices?.[0]?.message) {
      throw new AppError(
        'LLM_PROVIDER_ERROR',
        `Groq API error (${res.status}): ${data.error?.message ?? 'Unexpected response'}`,
        502,
        data,
      );
    }

    const msg = data.choices[0].message;
    return {
      content: msg.content ?? null,
      toolCalls: msg.tool_calls ?? [],
      model: data.model ?? env.GROQ_MODEL,
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined,
    };
  }
}

export const llmProvider: LlmProvider = new GroqLlmProvider();
