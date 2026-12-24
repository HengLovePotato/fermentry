import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import { createVessel, listVessels, vesselBoard } from '#lib/server/services/vessels.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	const weeks = event.url.searchParams.get('weeks') ?? undefined;
	const [vessels, archived, board] = await Promise.all([
		listVessels(user),
		listVessels(user, { archived: true }),
		orError(() => vesselBoard(user, { weeks }))
	]);
	return { vessels, archived, board };
};

export const actions: Actions = {
	create: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(() => createVessel(user, values), values, 'create');
		if (!('id' in result)) return result;
		return { form: 'create', created: result.name };
	}
};
