import type { PoolClient } from 'pg';
import { query } from '../db/pool.js';

export type AuditActorType = 'owner' | 'operator' | 'agent' | 'system' | 'debtor';

export interface AuditEventInput {
  businessId: string;
  actorType: AuditActorType;
  actorId: string;
  eventType: string;
  entityType: string;
  entityId: string;
  reason: string;
  policyVersion?: number | null;
  metadata?: Record<string, unknown>;
}

/**
 * Append-only immutable audit event log.
 * Never store private keys, secrets, or session tokens in metadata.
 */
export async function recordAuditEvent(
  input: AuditEventInput,
  client?: PoolClient,
): Promise<string> {
  const sql = `
    INSERT INTO audit_events (
      business_id, actor_type, actor_id, event_type,
      entity_type, entity_id, reason, policy_version, metadata_json
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id
  `;
  const params = [
    input.businessId,
    input.actorType,
    input.actorId,
    input.eventType,
    input.entityType,
    input.entityId,
    input.reason,
    input.policyVersion ?? null,
    JSON.stringify(input.metadata ?? {}),
  ];
  const res = client
    ? await client.query<{ id: string }>(sql, params)
    : await query<{ id: string }>(sql, params);
  return res.rows[0]!.id;
}

export async function listAuditEvents(
  businessId: string,
  opts?: { limit?: number; entityType?: string; entityId?: string },
) {
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 200);
  const conditions = ['business_id = $1'];
  const params: unknown[] = [businessId];

  if (opts?.entityType) {
    params.push(opts.entityType);
    conditions.push(`entity_type = $${params.length}`);
  }
  if (opts?.entityId) {
    params.push(opts.entityId);
    conditions.push(`entity_id = $${params.length}`);
  }

  params.push(limit);
  const res = await query(
    `SELECT id, business_id, actor_type, actor_id, event_type, entity_type, entity_id,
            reason, policy_version, metadata_json, created_at
     FROM audit_events
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT $${params.length}`,
    params,
  );
  return res.rows;
}

export async function createNotification(
  params: {
    businessId: string;
    userId?: string | null;
    type: string;
    payload: Record<string, unknown>;
  },
  client?: PoolClient,
) {
  const sql = `
    INSERT INTO notifications (business_id, user_id, type, payload_json)
    VALUES ($1, $2, $3, $4)
    RETURNING id, type, payload_json, created_at
  `;
  const values = [
    params.businessId,
    params.userId ?? null,
    params.type,
    JSON.stringify(params.payload),
  ];
  const res = client ? await client.query(sql, values) : await query(sql, values);
  return res.rows[0];
}
