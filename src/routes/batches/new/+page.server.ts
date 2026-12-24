import { redirect } from '@sveltejs/kit';
import { todayIn } from '#lib/domain/dates.ts';
import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { createBatch, DEFAULT_DURATION_DAYS, vesselChoices } from '#lib/server/services/batches.ts';
import { listRecipes } from '#lib/server/services/recipes.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	const today = todayIn(user.timeZone);
	const recipes = await listRecipes(user);
	const params = event.url.searchParams;
	const recipe = recipes.find((r) => r.id === params.get('recipe'));
	const duration = recipe?.durationDays ?? DEFAULT_DURATION_DAYS;
	return {
		today,
		recipes,
		vessels: await vesselChoices(user, today, duration),
		prefill: {
			recipeId: recipe?.id ?? '',
			vesselId: params.get('vessel') ?? '',
			plannedStart: params.get('start') ?? today
		}
	};
};

export const actions: Actions = {
	default: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(() => createBatch(user, values), values);
		if (!('id' in result)) return result;
		redirect(303, `/batches/${result.id}?planned=1`);
	}
};
