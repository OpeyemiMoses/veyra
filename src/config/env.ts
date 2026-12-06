import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_BASE_URL: z.string().url().default('http://localhost:3001'),
  AUTH_SESSION_SECRET: z.string().min(32, 'AUTH_SESSION_SECRET must be at least 32 characters'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // LLM (Groq)
  LLM_PROVIDER: z.enum(['groq']).default('groq'),
  GROQ_API_KEY: z.string().min(1, 'GROQ_API_KEY is required'),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),

  // Celo Mainnet
  CELO_CHAIN_ID: z.coerce.number().int().default(42220),
  CELO_RPC_URL: z.string().url().default('https://forno.celo.org'),
  CELO_EXPLORER_URL: z.string().url().default('https://celoscan.io'),
  CELO_CNGN_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default('0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f'),
  CELO_CNGN_DECIMALS: z.coerce.number().int().default(6),
  CELO_USDT_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default('0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e'),
  CELO_USDT_DECIMALS: z.coerce.number().int().default(6),
  CELO_REQUIRED_CONFIRMATIONS: z.coerce.number().int().min(1).default(2),

  // Textile FX v2
  TEXTILE_FX_BASE_URL: z.string().url().default('https://api.textilecredit.com/v2'),
  TEXTILE_FX_API_KEY: z.string().optional().default(''),
  TEXTILE_INCLUDE_ATTRIBUTION: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  ERC8021_BUILDER_CODE: z.string().optional().default('celo_c871b50d856a'),

  // Altana
  ALTANA_CHAIN: z.enum(['celo', 'celo-sepolia']).default('celo'),
  ALTANA_RPC_URL: z.string().url().default('https://forno.celo.org'),
  SESSION_KEY_ENCRYPTION_SECRET: z
    .string()
    .min(32, 'SESSION_KEY_ENCRYPTION_SECRET must be at least 32 characters'),

  // ERC-8004
  ERC8004_REGISTRY_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default('0x8004A169FB4a3325136EB29fA0ceB6D2e539a432'),
  ERC8004_AGENT_ID: z.string().optional().default(''),
  ERC8004_AGENT_URI: z.string().optional().default(''),
  ERC8004_REGISTRAR_PRIVATE_KEY: z.string().optional().default(''),

  // WhatsApp Transport ('meta' = official Meta Cloud API, 'baileys' = linked WhatsApp Web Multi-Device via Postgres)
  WHATSAPP_PROVIDER: z.enum(['meta', 'baileys']).default('meta'),
  WHATSAPP_ADMIN_BUSINESS_ID: z.string().optional().default(''),
  WHATSAPP_API_VERSION: z.string().default('v23.0'),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional().default(''),
  WHATSAPP_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_APP_SECRET: z.string().optional().default(''),
  WHATSAPP_REMINDER_TEMPLATE_NAME: z.string().optional().default(''),
  WHATSAPP_REMINDER_TEMPLATE_LANG: z.string().default('en_US'),

  // Kill switches & background collection scheduler
  TREASURY_CONVERSIONS_ENABLED: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  OUTBOUND_MESSAGING_ENABLED: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  COLLECTION_SWEEP_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(0),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const formatted = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid environment configuration: ${formatted}`);
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function isWhatsAppOutboundConfigured(env: Env = getEnv()): boolean {
  if (env.WHATSAPP_PROVIDER === 'baileys') return true;
  return Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

export function isWhatsAppWebhookVerificationConfigured(env: Env = getEnv()): boolean {
  return Boolean(env.WHATSAPP_VERIFY_TOKEN && env.WHATSAPP_APP_SECRET);
}
