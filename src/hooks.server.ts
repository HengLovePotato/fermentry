import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { config } from '#lib/server/config.ts';
import { SESSION_COOKIE } from '#lib/server/auth/tokens.ts';
import { validateSession } from '#lib/server/services/auth.ts';

/** Pages that need a signed-in user. The API checks for itself and answers 401 instead. */
const PROTECTED = ['/today', '/batches', '/vessels', '/recipes', '/settings'];
const isProtected = (path: string) => PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

function bearerToken(header: string | null): string | null {
	const match = header?.match(/^Bearer\s+(\S+)$/i);
	return match?.[1] ?? null;
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.sessionToken = null;
	const { pathname } = event.url;
	const isApi = pathname.startsWith('/api/');

	const bearer = isApi ? bearerToken(event.request.headers.get('authorization')) : null;
	const token = bearer ?? event.cookies.get(SESSION_COOKIE) ?? null;
	if (token) {
		const session = await validateSession(token);
		if (session) {
			event.locals.user = session.user;
			event.locals.sessionToken = token;
			if (session.renewed && !bearer) {
				event.cookies.set(SESSION_COOKIE, token, {
					path: '/',
					httpOnly: true,
					sameSite: 'lax',
					secure: config().COOKIE_SECURE,
					expires: session.expiresAt
				});
			}
		} else if (!bearer) {
			event.cookies.delete(SESSION_COOKIE, { path: '/' });
		}
	}

	if (!isApi && !event.locals.user && isProtected(pathname)) {
		redirect(303, `/login?next=${encodeURIComponent(pathname + event.url.search)}`);
	}

	const response = await resolve(event);
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	if (isApi) response.headers.set('cache-control', 'no-store');
	return response;
};

export const handleError: HandleServerError = (caught) => {
	// Unknown errors are bugs: log them, and keep the default "Internal Error" for the user.
	if (caught.kind === 'unknown') console.error(caught.error);
};
