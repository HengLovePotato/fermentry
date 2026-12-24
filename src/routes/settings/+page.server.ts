import { redirect } from '@sveltejs/kit';
import { attempt, formValues, withoutSecrets } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { clearSessionCookie } from '#lib/server/http.ts';
import { changePassword, deleteAccount, updateProfile } from '#lib/server/services/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	userOrRedirect(event);
	return { timeZones: Intl.supportedValuesOf('timeZone') };
};

export const actions: Actions = {
	profile: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(() => updateProfile(user.id, values), values, 'profile');
		if (!('id' in result)) return result;
		return { form: 'profile', saved: true };
	},
	password: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await changePassword(user.id, event.locals.sessionToken, values);
				return { ok: true as const };
			},
			withoutSecrets(values),
			'password'
		);
		if (!('ok' in result)) return result;
		return { form: 'password', saved: true };
	},
	delete: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await deleteAccount(user.id, values.password);
				return { ok: true as const };
			},
			{},
			'delete'
		);
		if (!('ok' in result)) return result;
		clearSessionCookie(event.cookies);
		redirect(303, '/');
	}
};
