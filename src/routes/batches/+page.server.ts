import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import { listBatches } from '#lib/server/services/batches.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	const view = event.url.searchParams.get('view') ?? 'active';
	return { view, batches: await orError(() => listBatches(user, { view })) };
};
