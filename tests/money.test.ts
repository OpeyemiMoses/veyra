import { describe, expect, it } from 'vitest';
import {
  formatUnitsToDecimal,
  parseDecimalToUnits,
  scaleUnits,
  tokenRawToMinorUnits,
} from '../src/lib/money.js';

describe('Deterministic BigInt Money Math', () => {
  it('parses decimal currency strings accurately without floating point drift', () => {
    expect(parseDecimalToUnits('850000', 2)).toBe(85000000n);
    expect(parseDecimalToUnits('850,000.50', 2)).toBe(85000050n);
    expect(parseDecimalToUnits('12.345678', 6)).toBe(12345678n);
    expect(() => parseDecimalToUnits('12.345', 2)).toThrow();
    expect(() => parseDecimalToUnits('-10', 2)).toThrow();
  });

  it('formats units cleanly to decimal strings', () => {
    expect(formatUnitsToDecimal(85000050n, 2)).toBe('850000.50');
    expect(formatUnitsToDecimal(5000000n, 6)).toBe('5.000000');
    expect(formatUnitsToDecimal(5000000n, 6, true)).toBe('5');
  });

  it('scales between fiat minor units (2 dec) and Celo stablecoins (6 dec) losslessly', () => {
    const ngnMinor = parseDecimalToUnits('200000.00', 2); // 20,000,000 kobo
    const cngnRaw = scaleUnits(ngnMinor, 2, 6);
    expect(cngnRaw).toBe(200000_000000n);

    const { minorUnits, remainderRaw } = tokenRawToMinorUnits(cngnRaw + 123n, 6, 2);
    expect(minorUnits).toBe(ngnMinor);
    expect(remainderRaw).toBe(123n);
  });
});
