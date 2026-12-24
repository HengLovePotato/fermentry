import { userOrRedirect } from '#lib/server/guard.ts';
import { listRecipes } from '#lib/server/services/recipes.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => ({
	recipes: await listRecipes(userOrRedirect(event))
});
