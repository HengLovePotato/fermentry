import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { setSessionCookie, enforceAuthRateLimit } from '#lib/server/http.ts';

export { setSessionCookie, enforceAuthRateLimit };

/** Only same-site relative paths are allowed as a post-login destination. */
export function safeNext(event: RequestEvent | URL, fallback = '/today'): string {
	const url = event instanceof URL ? event : event.url;
	const next = url.searchParams.get('next') ?? '';
	return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
		? next
		: fallback;
}

export type { Cookies };
