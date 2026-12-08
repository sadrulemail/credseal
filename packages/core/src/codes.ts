/**
 * Verification codes printed on certificates, such as `7K2M-9QXD-4TPA`.
 *
 * Crockford base32 (no I, L, O, U, so codes survive being read aloud or retyped), 11 random symbols
 * (55 bits) and one check symbol. Odd weights make every single-symbol typo change the check symbol.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LOOKUP = new Map([...ALPHABET].map((char, index) => [char, index]));
const RANDOM_LENGTH = 11;

function checkSymbol(values: number[]): string {
  const sum = values.reduce((total, value, index) => total + value * (2 * index + 1), 0);
  return ALPHABET[sum % 32]!;
}

/** A new random code, 12 symbols without separators. Format it for people with `formatCode`. */
export function generateVerificationCode(): string {
  const bytes = new Uint8Array(RANDOM_LENGTH);
  crypto.getRandomValues(bytes);
  const values = [...bytes].map((byte) => byte & 31);
  return values.map((value) => ALPHABET[value]).join('') + checkSymbol(values);
}

/** `7K2M9QXD4TPA` as `7K2M-9QXD-4TPA`. */
export function formatCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

/**
 * The canonical form of a code someone typed or scanned (any case, dashes and spaces, O for 0,
 * I or L for 1), or null when it is not a well-formed code.
 */
export function normalizeCode(input: string): string | null {
  const clean = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (clean.length !== RANDOM_LENGTH + 1) return null;
  const values: number[] = [];
  for (const char of clean.slice(0, RANDOM_LENGTH)) {
    const value = LOOKUP.get(char);
    if (value === undefined) return null;
    values.push(value);
  }
  return checkSymbol(values) === clean[RANDOM_LENGTH] ? clean : null;
}
