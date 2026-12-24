import { api, idParam, readJson, requireUser } from '#lib/server/http.ts';
import { transitionBatch } from '#lib/server/services/batches.ts';

/** Body: `{ "to": "fermenting", "on"?: "YYYY-MM-DD", "note"?: "...", "vesselId"?: uuid }`. */
export const POST = api(async (event) =>
	transitionBatch(requireUser(event), idParam(event, 'Batch'), await readJson(event))
);
