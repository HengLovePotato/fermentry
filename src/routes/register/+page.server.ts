import { redirect } from '@sveltejs/kit';
import { enforceAuthRateLimit, safeNext, setSessionCookie } from '#lib/server/auth/cookies.ts';
import { attempt, formValues, withoutSecrets } from '#lib/server/forms.ts';
import { register } from '#lib/server/services/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	if (event.locals.user) redirect(303, safeNext(event));
};

export const actions: Actions = {
	default: async (event) => {
		const values = formValues(await event.request.formData());
		const result = await attempt(async () => {
			enforceAuthRateLimit(event, 'register');
			return register(values);
		}, withoutSecrets(values));
		if (!('token' in result)) return result;
		setSessionCookie(event.cookies, result.token, result.expiresAt);
		redirect(303, safeNext(event, '/vessels?welcome=1'));
	}
};
