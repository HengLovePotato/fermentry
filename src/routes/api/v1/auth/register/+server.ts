import {
	api,
	created,
	enforceAuthRateLimit,
	readJson,
	setSessionCookie
} from '#lib/server/http.ts';
import { register } from '#lib/server/services/auth.ts';

export const POST = api(async (event) => {
	enforceAuthRateLimit(event, 'register');
	const session = await register(await readJson(event));
	setSessionCookie(event.cookies, session.token, session.expiresAt);
	return created({
		user: session.user,
		token: session.token,
		expiresAt: session.expiresAt.toISOString()
	});
});
