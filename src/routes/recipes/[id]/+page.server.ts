import { redirect } from '@sveltejs/kit';
import { attempt, recipeFromForm } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import { deleteRecipe, getRecipe, updateRecipe } from '#lib/server/services/recipes.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	return { recipe: await orError(() => getRecipe(user, event.params.id)) };
};

export const actions: Actions = {
	save: async (event) => {
		const user = userOrRedirect(event);
		const { input, values, steps } = recipeFromForm(await event.request.formData());
		const result = await attempt(
			() => updateRecipe(user, event.params.id, input),
			{ ...values, steps },
			'save'
		);
		if (!('id' in result)) return result;
		return { form: 'save', saved: true };
	},
	delete: async (event) => {
		const user = userOrRedirect(event);
		await orError(() => deleteRecipe(user, event.params.id));
		redirect(303, '/recipes');
	}
};
