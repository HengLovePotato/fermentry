import { redirect } from '@sveltejs/kit';
import { clearSessionCookie } from '#lib/server/http.ts';
import { logout } from '#lib/server/services/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ locals, cookies }) => {
		if (locals.sessionToken) await logout(locals.sessionToken);
		clearSessionCookie(cookies);
		redirect(303, '/');
	}
};
