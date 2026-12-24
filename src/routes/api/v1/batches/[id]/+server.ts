import { api, idParam, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { deleteBatch, getBatch, updateBatch } from '#lib/server/services/batches.ts';

export const GET = api(async (event) => getBatch(requireUser(event), idParam(event, 'Batch')));

export const PATCH = api(async (event) =>
	updateBatch(requireUser(event), idParam(event, 'Batch'), await readJson(event))
);

export const DELETE = api(async (event) => {
	await deleteBatch(requireUser(event), idParam(event, 'Batch'));
	return noContent();
});
