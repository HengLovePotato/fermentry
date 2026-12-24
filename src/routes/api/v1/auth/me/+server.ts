import { api, clearSessionCookie, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { deleteAccount, getUser, updateProfile } from '#lib/server/services/auth.ts';

export const GET = api(async (event) => getUser(requireUser(event).id));

export const PATCH = api(async (event) =>
	updateProfile(requireUser(event).id, await readJson(event))
);

/** Deletes the account and all its data. Body: `{ "password": "..." }`. */
export const DELETE = api(async (event) => {
	const user = requireUser(event);
	const body = (await readJson(event)) as { password?: unknown } | null;
	await deleteAccount(user.id, body?.password);
	clearSessionCookie(event.cookies);
	return noContent();
});
