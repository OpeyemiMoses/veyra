import { describe, expect, it } from 'vitest';
import { toIsoDate } from '../src/lib/date.js';

describe('Date normalization helper', () => {
  it('converts PostgreSQL Date instances to canonical YYYY-MM-DD', () => {
    const pgDate = new Date('2026-12-03T00:00:00.000Z');
    expect(toIsoDate(pgDate)).toBe('2026-12-03');
  });

  it('preserves ISO date strings and handles null/empty safely', () => {
    expect(toIsoDate('2026-12-03')).toBe('2026-12-03');
    expect(toIsoDate('2026-12-03T14:22:00.000Z')).toBe('2026-12-03');
    expect(toIsoDate(null)).toBe('');
  });
});
