/**
 * Safely normalizes PostgreSQL DATE/TIMESTAMPTZ values (returned as JS Date objects by node-postgres)
 * or ISO strings into canonical "YYYY-MM-DD" strings without calling Date.prototype.toString().
 */
export function toIsoDate(value: unknown): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return value.toISOString().slice(0, 10);
  }
  return String(value ?? '').slice(0, 10);
}
