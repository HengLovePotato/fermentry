import { api, enforceAuthRateLimit, readJson, setSessionCookie } from '#lib/server/http.ts';
import { login } from '#lib/server/services/auth.ts';

export const POST = api(async (event) => {
	enforceAuthRateLimit(event, 'login');
	const session = await login(await readJson(event));
	setSessionCookie(event.cookies, session.token, session.expiresAt);
	return {
		user: session.user,
		token: session.token,
		expiresAt: session.expiresAt.toISOString()
	};
});
