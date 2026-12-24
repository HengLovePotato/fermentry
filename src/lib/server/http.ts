/** Helpers for the JSON API route handlers under src/routes/api/v1. */
import { json, type Cookies, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { config } from '#lib/server/config.ts';
import { SESSION_COOKIE } from '#lib/server/auth/tokens.ts';
import { hitRateLimit } from '#lib/server/auth/rate-limit.ts';
import { AppError, badRequest, unauthorized } from '#lib/server/errors.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';

export interface ErrorBody {
	error: {
		code: string;
		message: string;
		fields?: Record<string, string>;
		details?: Record<string, unknown>;
	};
}

export function errorResponse(error: AppError, headers?: HeadersInit): Response {
	const body: ErrorBody = {
		error: {
			code: error.code,
			message: error.message,
			...(error.fields ? { fields: error.fields } : {}),
			...(error.details ? { details: error.details } : {})
		}
	};
	return json(body, { status: error.status, headers });
}

/**
 * Wraps a handler: a returned Response is sent as is, any other value becomes JSON (200), and
 * AppErrors become `{ error: { code, message, fields? } }` with their status.
 */
export function api<E extends RequestEvent>(
	handler: (event: E) => Promise<unknown>
): RequestHandler {
	return (async (event: E) => {
		try {
			const result = await handler(event);
			if (result instanceof Response) return result;
			return json(result);
		} catch (error) {
			if (error instanceof AppError) {
				return errorResponse(
					error,
					error.code === 'rate_limited' ? { 'retry-after': error.fields?._ ?? '900' } : undefined
				);
			}
			throw error;
		}
	}) as unknown as RequestHandler;
}

export function requireUser(event: RequestEvent): PublicUser {
	if (!event.locals.user) throw unauthorized();
	return event.locals.user;
}

/** Reads a JSON body. Requiring the JSON content type also keeps plain cross-site form posts out. */
export async function readJson(event: RequestEvent): Promise<unknown> {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.toLowerCase().includes('application/json')) {
		throw new AppError(415 as number, 'bad_request', 'Send the body as application/json.');
	}
	try {
		return await event.request.json();
	} catch {
		throw badRequest('The request body is not valid JSON.');
	}
}

export function created(body: unknown, location?: string): Response {
	return json(body, { status: 201, headers: location ? { location } : undefined });
}

export function noContent(): Response {
	return new Response(null, { status: 204 });
}

export function setSessionCookie(cookies: Cookies, token: string, expiresAt: Date) {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: config().COOKIE_SECURE,
		expires: expiresAt
	});
}

export function clearSessionCookie(cookies: Cookies) {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Throws 429 when this client has used up its sign-in attempts. */
export function enforceAuthRateLimit(event: RequestEvent, action: string) {
	let ip = 'unknown';
	try {
		ip = event.getClientAddress();
	} catch {
		// Not available in every environment (e.g. some test harnesses).
	}
	const { allowed, retryAfterSeconds } = hitRateLimit(`${action}:${ip}`, config().AUTH_RATE_LIMIT);
	if (!allowed) {
		throw new AppError(
			429,
			'rate_limited',
			`Too many attempts. Try again in ${Math.ceil(retryAfterSeconds / 60)} minutes.`,
			{ _: String(retryAfterSeconds) }
		);
	}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A route's `[id]` parameter; anything that is not a UUID can't exist, so it is a 404. */
export function idParam(event: RequestEvent, what = 'Resource', name = 'id'): string {
	const value = (event.params as Record<string, string | undefined>)[name] ?? '';
	if (!UUID.test(value)) throw new AppError(404, 'not_found', `${what} not found.`);
	return value;
}

/** Query string as a plain object (for Zod). */
export const query = (event: RequestEvent) => Object.fromEntries(event.url.searchParams);
