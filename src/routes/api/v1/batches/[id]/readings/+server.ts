import { api, created, idParam, readJson, requireUser } from '#lib/server/http.ts';
import { addReading, listReadings } from '#lib/server/services/readings.ts';

export const GET = api(async (event) => listReadings(requireUser(event), idParam(event, 'Batch')));

export const POST = api(async (event) =>
	created(await addReading(requireUser(event), idParam(event, 'Batch'), await readJson(event)))
);
