-- Veyra Canonical Financial & Multi-Business Schema (PostgreSQL)
-- Strict business_id scoping, integer/raw unit storage, idempotent payment & webhook constraints.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'password',
  whatsapp_phone TEXT UNIQUE,
  active_business_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id);

-- 2. Businesses & Memberships (Multi-business per owner, strict isolation)
CREATE TABLE IF NOT EXISTS businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  business_type TEXT NOT NULL DEFAULT 'general',
  description TEXT NOT NULL DEFAULT '',
  operating_denomination TEXT NOT NULL CHECK (operating_denomination IN ('NGN', 'USD')),
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  agent_paused BOOLEAN NOT NULL DEFAULT FALSE,
  treasury_paused BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'setup_pending' CHECK (status IN ('setup_pending', 'operational', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'operator', 'viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_business_members_user ON business_members(user_id);

-- 3. Dedicated Treasury Wallet per Business (Altana on Celo — NO pooled wallet)
CREATE TABLE IF NOT EXISTS business_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'altana',
  chain_id INTEGER NOT NULL,
  wallet_address TEXT NOT NULL UNIQUE,
  provider_wallet_id TEXT,
  passkey_credential_id TEXT,
  owner_admin_address TEXT,
  provisioning_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    provisioning_status IN ('pending', 'counterfactual', 'active', 'suspended')
  ),
  owner_admin_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    owner_admin_status IN ('pending', 'passkey_configured', 'key_configured', 'revoked')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ERC-8004 Agent Identity & Per-Business Instances
CREATE TABLE IF NOT EXISTS agent_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_type TEXT NOT NULL DEFAULT 'veyra_operator',
  erc8004_identifier TEXT NOT NULL,
  registry_address TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  owner_wallet_address TEXT NOT NULL,
  agent_uri TEXT NOT NULL,
  registration_tx_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (chain_id, registry_address, erc8004_identifier)
);

CREATE TABLE IF NOT EXISTS business_agent_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
  agent_identity_id UUID REFERENCES agent_identities(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'disabled')),
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Restricted, Revocable Altana Session Permissions (Collection & Treasury Separated)
CREATE TABLE IF NOT EXISTS agent_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES business_wallets(id) ON DELETE CASCADE,
  permission_type TEXT NOT NULL CHECK (permission_type IN ('collection', 'treasury_conversion', 'external_transfer')),
  provider_permission_id TEXT, -- on-chain keyHash
  session_public_key TEXT NOT NULL,
  serialized_session_json JSONB NOT NULL,
  encrypted_session_private_key TEXT NOT NULL,
  scope_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  limits_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  grant_tx_hash TEXT,
  revoke_tx_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_grant' CHECK (
    status IN ('pending_grant', 'active', 'revoked', 'expired', 'failed')
  ),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agent_permissions_biz ON agent_permissions(business_id, permission_type, status);

-- 6. Versioned Deterministic Business Policies
CREATE TABLE IF NOT EXISTS business_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('collection', 'arrangement', 'treasury_conversion', 'communication')),
  version INTEGER NOT NULL DEFAULT 1,
  configuration_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'disabled')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, policy_type, version)
);
CREATE INDEX IF NOT EXISTS idx_business_policies_active ON business_policies(business_id, policy_type, status);

-- 7. Debtors & Receivables (Strictly Business-Scoped)
CREATE TABLE IF NOT EXISTS debtors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  email TEXT,
  phone TEXT, -- normalized E.164 digits
  preferred_channel TEXT CHECK (preferred_channel IN ('whatsapp', 'email', 'sms')),
  communication_consent_status TEXT NOT NULL DEFAULT 'granted' CHECK (
    communication_consent_status IN ('granted', 'pending', 'opted_out')
  ),
  opted_out_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_debtors_biz_phone ON debtors(business_id, phone);
CREATE INDEX IF NOT EXISTS idx_debtors_phone ON debtors(phone);

CREATE TABLE IF NOT EXISTS receivables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  debtor_id UUID NOT NULL REFERENCES debtors(id) ON DELETE RESTRICT,
  external_reference TEXT,
  description TEXT NOT NULL DEFAULT '',
  original_amount_minor BIGINT NOT NULL CHECK (original_amount_minor > 0),
  outstanding_amount_minor BIGINT NOT NULL CHECK (outstanding_amount_minor >= 0),
  denomination TEXT NOT NULL CHECK (denomination IN ('NGN', 'USD')),
  due_date DATE NOT NULL,
  preferred_settlement_asset TEXT NOT NULL CHECK (preferred_settlement_asset IN ('cNGN', 'USDT')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('draft', 'open', 'partially_paid', 'paid', 'overdue', 'disputed', 'cancelled', 'overpaid_review')
  ),
  priority_score INTEGER NOT NULL DEFAULT 0,
  priority_override INTEGER,
  promised_payment_date DATE,
  missed_promises_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_receivables_biz_status ON receivables(business_id, status);
CREATE INDEX IF NOT EXISTS idx_receivables_biz_due ON receivables(business_id, due_date);

CREATE TABLE IF NOT EXISTS receivable_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID NOT NULL REFERENCES receivables(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'email', 'sms')),
  contact_value TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_arrangements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID NOT NULL REFERENCES receivables(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('extension', 'instalment_plan', 'promise_to_pay')),
  terms_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (
    status IN ('proposed', 'active', 'completed', 'breached', 'rejected', 'cancelled')
  ),
  approved_by TEXT NOT NULL, -- 'policy:<version>' or 'user:<uuid>'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Fixed-Amount Payment Requests & Verified On-Chain Payments
CREATE TABLE IF NOT EXISTS payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID NOT NULL REFERENCES receivables(id) ON DELETE RESTRICT,
  reference TEXT NOT NULL UNIQUE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  token_amount_raw NUMERIC(78, 0) NOT NULL CHECK (token_amount_raw > 0),
  denomination TEXT NOT NULL CHECK (denomination IN ('NGN', 'USD')),
  token_symbol TEXT NOT NULL CHECK (token_symbol IN ('cNGN', 'USDT')),
  token_contract TEXT NOT NULL,
  token_decimals INTEGER NOT NULL,
  chain_id INTEGER NOT NULL,
  recipient_wallet TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK (
    status IN ('created', 'awaiting_payment', 'submitted', 'confirming', 'paid', 'partially_paid', 'expired', 'failed', 'under_review')
  ),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_requests_biz ON payment_requests(business_id, receivable_id, status);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID REFERENCES receivables(id) ON DELETE RESTRICT,
  payment_request_id UUID REFERENCES payment_requests(id) ON DELETE RESTRICT,
  chain_id INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  token_contract TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  from_address TEXT NOT NULL,
  to_address TEXT NOT NULL,
  amount_raw NUMERIC(78, 0) NOT NULL,
  amount_normalised TEXT NOT NULL,
  token_decimals INTEGER NOT NULL,
  block_number BIGINT,
  status TEXT NOT NULL CHECK (
    status IN ('submitted', 'confirming', 'paid', 'partially_paid', 'failed', 'under_review')
  ),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Hard replay protection: one chain Transfer log can NEVER be credited twice!
  UNIQUE (chain_id, tx_hash, log_index)
);
CREATE INDEX IF NOT EXISTS idx_payments_biz ON payments(business_id, status);

-- 9. Reconciliation Exceptions (Unmatched, Overpaid, Late, Wrong Token)
CREATE TABLE IF NOT EXISTS reconciliation_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID REFERENCES receivables(id),
  payment_request_id UUID REFERENCES payment_requests(id),
  payment_id UUID REFERENCES payments(id),
  exception_type TEXT NOT NULL CHECK (
    exception_type IN (
      'wrong_recipient', 'unexpected_token', 'amount_mismatch', 'overpayment',
      'expired_link_payment', 'reverted_tx', 'duplicate_tx', 'unmatched_transfer',
      'balance_drift', 'conversion_output_mismatch'
    )
  ),
  details_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'ignored')),
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Append-Only Internal Financial Ledger
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('collection_credit', 'conversion_debit', 'conversion_credit', 'payout_debit', 'adjustment', 'overpayment_credit')
  ),
  asset TEXT NOT NULL,
  amount_raw NUMERIC(78, 0) NOT NULL CHECK (amount_raw > 0),
  amount_normalised TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
  reference_type TEXT NOT NULL,
  reference_id UUID NOT NULL,
  chain_id INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ledger_biz_asset ON ledger_entries(business_id, asset);

-- 11. Treasury Conversions (Decoupled Lifecycle — Textile FX v2)
CREATE TABLE IF NOT EXISTS conversions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source_payment_id UUID REFERENCES payments(id),
  source_asset TEXT NOT NULL CHECK (source_asset IN ('cNGN', 'USDT')),
  destination_asset TEXT NOT NULL CHECK (destination_asset IN ('cNGN', 'USDT')),
  source_amount_raw NUMERIC(78, 0) NOT NULL,
  quoted_output_raw NUMERIC(78, 0),
  actual_output_raw NUMERIC(78, 0),
  fee_amount_raw NUMERIC(78, 0),
  rate_ray TEXT,
  provider TEXT NOT NULL DEFAULT 'textile_fx_v2',
  provider_quote_id TEXT,
  provider_claim_token TEXT,
  quote_payload_json JSONB,
  quote_expires_at TIMESTAMPTZ,
  source_tx_hash TEXT,
  destination_tx_hash TEXT,
  attribution_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  policy_version INTEGER,
  status TEXT NOT NULL CHECK (
    status IN (
      'not_required', 'eligible', 'quote_requested', 'quoted',
      'awaiting_execution', 'submitted', 'confirming', 'completed',
      'failed', 'expired', 'unavailable', 'manual_review'
    )
  ),
  failure_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversions_biz ON conversions(business_id, status);

-- 12. Messaging, Debtor Responses & Conversation History
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID REFERENCES receivables(id) ON DELETE SET NULL,
  debtor_id UUID REFERENCES debtors(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'email', 'sms', 'api_chat')),
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  provider_message_id TEXT,
  content TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (
    delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')
  ),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_biz_recv ON messages(business_id, receivable_id, created_at DESC);

CREATE TABLE IF NOT EXISTS debtor_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  receivable_id UUID NOT NULL REFERENCES receivables(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  intent TEXT NOT NULL CHECK (
    intent IN (
      'willing_to_pay', 'needs_more_time', 'requests_partial_payment',
      'requests_discount', 'disputes_debt', 'claims_already_paid', 'cannot_pay',
      'refuses_to_pay', 'opt_out', 'unclear'
    )
  ),
  extracted_terms_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  requires_owner_review BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'api_chat')),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content TEXT NOT NULL,
  tool_calls_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agent_conv_biz ON agent_conversations(business_id, user_id, created_at DESC);

-- 13. Obligations, Forecasts, Approvals, Notifications, Webhooks & Immutable Audit Events
CREATE TABLE IF NOT EXISTS obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  denomination TEXT NOT NULL CHECK (denomination IN ('NGN', 'USD')),
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'paid', 'cancelled')),
  source TEXT NOT NULL DEFAULT 'owner_recorded',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forecast_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  horizon TEXT NOT NULL CHECK (horizon IN ('today', '7d', '30d', '90d')),
  scenario TEXT NOT NULL CHECK (scenario IN ('conservative', 'expected', 'optimistic')),
  denomination TEXT NOT NULL CHECK (denomination IN ('NGN', 'USD')),
  verified_balance_minor BIGINT NOT NULL,
  estimated_inflows_minor BIGINT NOT NULL,
  promised_inflows_minor BIGINT NOT NULL,
  estimated_outflows_minor BIGINT NOT NULL,
  estimated_net_position_minor BIGINT NOT NULL,
  assumptions_json JSONB NOT NULL,
  confidence_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  action_payload_json JSONB NOT NULL,
  action_payload_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  policy_result JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  requested_by_agent BOOLEAN NOT NULL DEFAULT TRUE,
  decided_by_user UUID REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('owner', 'operator', 'agent', 'system', 'debtor')),
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  policy_version INTEGER,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_events_biz ON audit_events(business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  external_event_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_event_id)
);

-- Migration tracking
CREATE TABLE IF NOT EXISTS schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
