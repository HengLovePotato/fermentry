import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'fermentry_session';

/** 256 bits of randomness, URL-safe. Only its hash is stored. */
export function generateSessionToken(): string {
	return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}
