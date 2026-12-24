/** Runtime settings read from the environment (see .env.example). Read on every call so tests
 * and scripts can change process.env before use. */
export interface AppConfig {
	SESSION_TTL_DAYS: number;
	COOKIE_SECURE: boolean;
	AUTH_RATE_LIMIT: number;
}

function positiveInt(value: string | undefined, fallback: number): number {
	const n = Number(value);
	return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function config(): AppConfig {
	const env = process.env;
	const secureSetting = (env.COOKIE_SECURE ?? 'auto').toLowerCase();
	const secure =
		secureSetting === 'true' ||
		(secureSetting === 'auto' && (env.ORIGIN ?? '').startsWith('https://'));
	return {
		SESSION_TTL_DAYS: positiveInt(env.SESSION_TTL_DAYS, 30),
		COOKIE_SECURE: secure,
		AUTH_RATE_LIMIT: positiveInt(env.AUTH_RATE_LIMIT, 10)
	};
}
