import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

function deriveAesKey(rawSecret: string): Buffer {
  // Derive deterministic 32-byte key from configured hex/string secret
  if (/^[0-9a-fA-F]{64}$/.test(rawSecret)) {
    return Buffer.from(rawSecret, 'hex');
  }
  return createHash('sha256').update(rawSecret, 'utf8').digest();
}

export function encryptAccountNumber(plain: string, secret: string): string {
  if (!secret || secret.length < 16) {
    throw new Error('PAYEE_ENCRYPTION_KEY is missing or too short.');
  }
  const key = deriveAesKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${encrypted.toString('hex')}:${authTag.toString('hex')}`;
}

export function decryptAccountNumber(ciphertext: string, secret: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted account payload format.');
  }
  const [ivHex, encHex, tagHex] = parts;
  const key = deriveAesKey(secret);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskAccountNumber(accountNumber: string): string {
  const clean = accountNumber.trim();
  if (clean.length <= 4) {
    return `••••${clean}`;
  }
  return `••••${clean.slice(-4)}`;
}

export function hashMemberToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
