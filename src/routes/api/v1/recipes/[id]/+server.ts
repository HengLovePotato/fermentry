import { api, idParam, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { deleteRecipe, getRecipe, updateRecipe } from '#lib/server/services/recipes.ts';

export const GET = api(async (event) => getRecipe(requireUser(event), idParam(event, 'Recipe')));

/** Replaces the recipe, steps included. */
export const PUT = api(async (event) =>
	updateRecipe(requireUser(event), idParam(event, 'Recipe'), await readJson(event))
);

export const DELETE = api(async (event) => {
	await deleteRecipe(requireUser(event), idParam(event, 'Recipe'));
	return noContent();
});
