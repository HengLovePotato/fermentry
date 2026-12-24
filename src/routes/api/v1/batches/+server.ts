import { api, created, query, readJson, requireUser } from '#lib/server/http.ts';
import { createBatch, listBatches } from '#lib/server/services/batches.ts';

/** `?view=active|planned|finished|all` (default active). */
export const GET = api(async (event) => listBatches(requireUser(event), query(event)));

export const POST = api(async (event) => {
	const batch = await createBatch(requireUser(event), await readJson(event));
	return created(batch, `/api/v1/batches/${batch.id}`);
});
