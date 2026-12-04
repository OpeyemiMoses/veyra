const ERC8021_MARKER = '80218021802180218021802180218021';
const CODE_REGEX = /^[a-z0-9_]{1,32}$/;

/**
 * Encodes an ERC-8021 Schema-0 attribution suffix (`codes | length | 0x00 | 16-byte marker`)
 * byte-for-byte identical to `ox/erc8021` `Attribution.toDataSuffix({ codes })`.
 */
export function buildErc8021Suffix(codes: string[]): `0x${string}` {
  const valid = [...new Set(codes.filter((c) => CODE_REGEX.test(c)))];
  if (valid.length === 0) return '0x';
  const joined = valid.join(',');
  let asciiHex = '';
  for (let i = 0; i < joined.length; i++) {
    asciiHex += joined.charCodeAt(i).toString(16).padStart(2, '0');
  }
  const lenHex = joined.length.toString(16).padStart(2, '0');
  return `0x${asciiHex}${lenHex}00${ERC8021_MARKER}`;
}

export function getCheckoutAttributionCodes(): string[] {
  const configured = (process.env.NEXT_PUBLIC_ERC8021_BUILDER_CODE || 'celo_c871b50d856a').trim();
  const codes: string[] = [];
  if (CODE_REGEX.test(configured)) codes.push(configured);
  codes.push('veyra');
  return codes;
}

export function appendErc8021Attribution(
  calldata: `0x${string}`,
  codes: string[] = getCheckoutAttributionCodes(),
): `0x${string}` {
  const suffix = buildErc8021Suffix(codes);
  if (suffix === '0x') return calldata;
  return `${calldata}${suffix.slice(2)}` as `0x${string}`;
}
