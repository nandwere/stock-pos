// src/lib/mpesa-secrets.server.ts — merchant Daraja credentials are stored AES-256-GCM encrypted.
// The key comes from MPESA_SECRET_KEY (any long random string). Losing it means merchants must re-enter their credentials.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const keyFrom = (secret: string) => createHash('sha256').update(secret).digest();

export function encryptSecret(plain: string, secret: string): string {
  if (!secret) throw new Error('MPESA_SECRET_KEY is not set');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join(':');
}

export function decryptSecret(blob: string, secret: string): string {
  if (!secret) throw new Error('MPESA_SECRET_KEY is not set');
  const [v, iv, tag, ct] = blob.split(':');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Unrecognised secret format');
  const d = createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}
