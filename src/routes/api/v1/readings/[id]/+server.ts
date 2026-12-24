import { api, idParam, noContent, requireUser } from '#lib/server/http.ts';
import { deleteReading } from '#lib/server/services/readings.ts';

export const DELETE = api(async (event) => {
	await deleteReading(requireUser(event), idParam(event, 'Reading'));
	return noContent();
});
