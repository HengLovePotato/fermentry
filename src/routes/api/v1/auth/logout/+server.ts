import { api, clearSessionCookie, noContent } from '#lib/server/http.ts';
import { logout } from '#lib/server/services/auth.ts';

export const POST = api(async (event) => {
	if (event.locals.sessionToken) await logout(event.locals.sessionToken);
	clearSessionCookie(event.cookies);
	return noContent();
});
