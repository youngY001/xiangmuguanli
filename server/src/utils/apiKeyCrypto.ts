import crypto from 'crypto';
import { env } from '../config/env';

/** 使用 SHA-256 HMAC 对 API Key 做哈希（微秒级，远快于 bcrypt 的 50-100ms） */
export function hashApiKey(rawKey: string): string {
  return crypto.createHmac('sha256', env.apiKeySecret).update(rawKey).digest('hex');
}

/** 使用 timingSafeEqual 防止时序攻击 */
export function verifyApiKey(rawKey: string, storedHash: string): boolean {
  const computed = Buffer.from(hashApiKey(rawKey), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  if (computed.length !== stored.length) {return false;}
  return crypto.timingSafeEqual(computed, stored);
}