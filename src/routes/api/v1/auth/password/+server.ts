import { api, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { changePassword } from '#lib/server/services/auth.ts';

export const POST = api(async (event) => {
	const user = requireUser(event);
	await changePassword(user.id, event.locals.sessionToken, await readJson(event));
	return noContent();
});
