import { redirect } from '@sveltejs/kit';
import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import { deleteVessel, getVessel, updateVessel } from '#lib/server/services/vessels.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	return { vessel: await orError(() => getVessel(user, event.params.id)) };
};

export const actions: Actions = {
	save: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(() => updateVessel(user, event.params.id, values), values, 'save');
		if (!('id' in result)) return result;
		return { form: 'save', saved: true };
	},
	archive: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const archived = values.archived === 'true';
		const result = await attempt(
			() => updateVessel(user, event.params.id, { archived }),
			values,
			'archive'
		);
		if (!('id' in result)) return result;
		return { form: 'archive', saved: true };
	},
	delete: async (event) => {
		const user = userOrRedirect(event);
		const result = await attempt(
			async () => {
				await deleteVessel(user, event.params.id);
				return { ok: true as const };
			},
			{},
			'delete'
		);
		if (!('ok' in result)) return result;
		redirect(303, '/vessels');
	}
};
