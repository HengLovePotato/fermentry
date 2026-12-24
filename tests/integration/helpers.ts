import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';

export interface ApiResponse<T = any> {
	status: number;
	body: T;
	headers: Headers;
}

export async function call<T = any>(
	method: string,
	path: string,
	{
		token,
		body,
		headers = {}
	}: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<ApiResponse<T>> {
	const response = await fetch(`${inject('baseUrl')}/api/v1${path}`, {
		method,
		headers: {
			...(body !== undefined ? { 'content-type': 'application/json' } : {}),
			...(token ? { authorization: `Bearer ${token}` } : {}),
			...headers
		},
		body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
	});
	const text = await response.text();
	let parsed: unknown;
	try {
		parsed = text ? JSON.parse(text) : null;
	} catch {
		parsed = text;
	}
	return { status: response.status, body: parsed as T, headers: response.headers };
}

export const PASSWORD = 'correct-horse-battery';

export function uniqueEmail(prefix = 'brewer') {
	return `${prefix}-${randomUUID().slice(0, 8)}@example.test`;
}

/** Registers a fresh user and returns its bearer token and profile. */
export async function newUser(overrides: Record<string, unknown> = {}) {
	const email = uniqueEmail();
	const res = await call('POST', '/auth/register', {
		body: { email, password: PASSWORD, displayName: 'Test Brewer', timeZone: 'UTC', ...overrides }
	});
	if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
	return { token: res.body.token as string, user: res.body.user, email };
}

/** Today's date in UTC (test users live in UTC unless they say otherwise). */
export function todayUtc(offsetDays = 0) {
	return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

let vesselCounter = 0;

/** Creates a vessel (23 L bucket unless told otherwise). */
export async function newVessel(token: string, overrides: Record<string, unknown> = {}) {
	vesselCounter += 1;
	const res = await call('POST', '/vessels', {
		token,
		body: { name: `Bucket ${vesselCounter}`, kind: 'bucket', capacityLiters: 23, ...overrides }
	});
	if (res.status !== 201) throw new Error(`vessel failed: ${JSON.stringify(res.body)}`);
	return res.body as { id: string; name: string };
}

/** Plans a 19 L beer batch in the vessel, starting today for 14 days unless told otherwise. */
export async function newBatch(
	token: string,
	vesselId: string,
	overrides: Record<string, unknown> = {}
) {
	const res = await call('POST', '/batches', {
		token,
		body: {
			name: 'Pale ale',
			kind: 'beer',
			vesselId,
			volumeLiters: 19,
			plannedStart: todayUtc(),
			durationDays: 14,
			...overrides
		}
	});
	if (res.status !== 201) throw new Error(`batch failed: ${JSON.stringify(res.body)}`);
	return res.body;
}

export function transition(token: string, batchId: string, body: Record<string, unknown>) {
	return call('POST', `/batches/${batchId}/transitions`, { token, body });
}

/** ISO instant `hours` before now. */
export function hoursAgo(hours: number) {
	return new Date(Date.now() - hours * 3_600_000).toISOString();
}
