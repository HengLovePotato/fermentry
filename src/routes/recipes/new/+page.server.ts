import { redirect } from '@sveltejs/kit';
import { attempt, recipeFromForm } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { createRecipe } from '#lib/server/services/recipes.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	userOrRedirect(event);
};

export const actions: Actions = {
	default: async (event) => {
		const user = userOrRedirect(event);
		const { input, values, steps } = recipeFromForm(await event.request.formData());
		const result = await attempt(() => createRecipe(user, input), { ...values, steps });
		if (!('id' in result)) return result;
		redirect(303, `/recipes/${result.id}`);
	}
};
