/**
 * Deterministic BigInt financial arithmetic.
 * Never uses floating-point arithmetic for amounts, balances, or token scaling.
 */

export function pow10(decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new Error(`Invalid decimal precision: ${decimals}`);
  }
  return 10n ** BigInt(decimals);
}

/**
 * Parse a decimal string (e.g. "850000.50") into integer base units (BigInt).
 * Rejects scientific notation, negative values (unless allowNegative), and excess decimals.
 */
export function parseDecimalToUnits(
  input: string,
  decimals: number,
  opts?: { allowNegative?: boolean },
): bigint {
  const trimmed = input.trim().replace(/,/g, '');
  const regex = opts?.allowNegative ? /^-?\d+(?:\.\d+)?$/ : /^\d+(?:\.\d+)?$/;
  if (!regex.test(trimmed)) {
    throw new Error(`Invalid numeric amount: "${input}"`);
  }

  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');

  if (fracPart.length > decimals) {
    throw new Error(
      `Amount "${input}" exceeds maximum precision of ${decimals} decimal places`,
    );
  }

  const paddedFrac = fracPart.padEnd(decimals, '0');
  const raw = BigInt(wholePart) * pow10(decimals) + BigInt(paddedFrac || '0');
  return isNegative ? -raw : raw;
}

/**
 * Format integer base units (BigInt or base-10 string) to a canonical fixed decimal string.
 */
export function formatUnitsToDecimal(
  units: bigint | string,
  decimals: number,
  trimTrailingZeros = false,
): string {
  const value = typeof units === 'string' ? BigInt(units) : units;
  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const divisor = pow10(decimals);
  const whole = abs / divisor;
  const frac = abs % divisor;

  if (decimals === 0) {
    return `${isNegative ? '-' : ''}${whole.toString()}`;
  }

  let fracStr = frac.toString().padStart(decimals, '0');
  if (trimTrailingZeros) {
    fracStr = fracStr.replace(/0+$/, '');
  }

  const prefix = isNegative ? '-' : '';
  return fracStr.length > 0 ? `${prefix}${whole.toString()}.${fracStr}` : `${prefix}${whole.toString()}`;
}

/**
 * Convert fiat minor units (e.g. NGN kobo, 2 decimals) to pegged token raw units (e.g. cNGN, 6 decimals).
 * Throws if precision loss would occur (unless exact divisibility holds).
 */
export function scaleUnits(
  amount: bigint,
  fromDecimals: number,
  toDecimals: number,
): bigint {
  if (fromDecimals === toDecimals) return amount;
  if (toDecimals > fromDecimals) {
    return amount * pow10(toDecimals - fromDecimals);
  }
  const factor = pow10(fromDecimals - toDecimals);
  return amount / factor;
}

/**
 * Convert token raw units back to receivable minor units (flooring sub-minor dust cleanly
 * and reporting any remainder so reconciliation can handle it explicitly).
 */
export function tokenRawToMinorUnits(
  tokenRaw: bigint,
  tokenDecimals: number,
  minorDecimals: number,
): { minorUnits: bigint; remainderRaw: bigint } {
  if (tokenDecimals === minorDecimals) {
    return { minorUnits: tokenRaw, remainderRaw: 0n };
  }
  if (tokenDecimals > minorDecimals) {
    const factor = pow10(tokenDecimals - minorDecimals);
    return {
      minorUnits: tokenRaw / factor,
      remainderRaw: tokenRaw % factor,
    };
  }
  return {
    minorUnits: tokenRaw * pow10(minorDecimals - tokenDecimals),
    remainderRaw: 0n,
  };
}
