import { api, created, readJson, requireUser } from '#lib/server/http.ts';
import { createRecipe, listRecipes } from '#lib/server/services/recipes.ts';

export const GET = api(async (event) => listRecipes(requireUser(event)));

export const POST = api(async (event) => {
	const recipe = await createRecipe(requireUser(event), await readJson(event));
	return created(recipe, `/api/v1/recipes/${recipe.id}`);
});
