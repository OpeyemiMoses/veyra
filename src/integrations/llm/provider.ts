export interface LlmToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: LlmToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface LlmCompletionResult {
  content: string | null;
  toolCalls: LlmToolCall[];
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface LlmProvider {
  readonly name: string;
  chat(params: {
    messages: LlmMessage[];
    tools?: LlmToolDefinition[];
    temperature?: number;
    maxTokens?: number;
    responseFormatJson?: boolean;
  }): Promise<LlmCompletionResult>;
}
