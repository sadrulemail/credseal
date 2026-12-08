import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

// OWASP Password Storage Cheat Sheet: N=2^14, r=8, p=5 matches its N=2^17, p=1 baseline at 16 MiB of memory.
const SCRYPT_PARAMS = { N: 16_384, r: 8, p: 5 } as const;
const SCRYPT_KEY_LENGTH = 64;

function scryptAsync(
  password: string,
  salt: Buffer,
  length: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, length, { ...options, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** scrypt password hash, self-describing: `scrypt$N$r$p$salt$hash` (salt and hash base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize('NFKC'), salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS);
  const { N, r, p } = SCRYPT_PARAMS;
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !n || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A password-hash-shaped value that never matches: keeps login timing equal for unknown e-mails. */
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$5$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(SCRYPT_KEY_LENGTH).toString('base64');

/**
 * Everything derived from the platform master key (KEY_ENCRYPTION_KEY), each use with its own
 * HKDF sub-key: encryption of issuers' Ed25519 signing keys at rest (AES-256-GCM) and keyed
 * hashes of API keys.
 */
export class KeyVault {
  private readonly encryptionKey: Buffer;
  private readonly secretHashKey: Buffer;

  constructor(masterKey: Buffer) {
    if (masterKey.length !== 32) throw new Error('The master key must be 32 bytes');
    const derive = (info: string) => Buffer.from(hkdfSync('sha256', masterKey, Buffer.alloc(0), info, 32));
    this.encryptionKey = derive('credseal/signing-keys/v1');
    this.secretHashKey = derive('credseal/secret-hash/v1');
  }

  /** Keyed hash of a high-entropy secret (an API key) for storage and lookup. */
  secretHash(scope: string, secret: string): string {
    return createHmac('sha256', this.secretHashKey).update(`${scope}|${secret}`).digest('hex');
  }

  /** AES-256-GCM envelope: `v1.<iv>.<tag>.<ciphertext>`, base64url parts. */
  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return ['v1', iv, tag, ciphertext]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  decrypt(envelope: string): string {
    const [version, iv, tag, ciphertext] = envelope.split('.');
    if (version !== 'v1' || !iv || !tag || !ciphertext) throw new Error('Unsupported key envelope');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString(
      'utf8',
    );
  }
}

export function randomToken(bytes = 16): string {
  return randomBytes(bytes).toString('base64url');
}
