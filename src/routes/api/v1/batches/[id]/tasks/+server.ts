import { api, created, idParam, readJson, requireUser } from '#lib/server/http.ts';
import { addTask } from '#lib/server/services/tasks.ts';

export const POST = api(async (event) =>
	created(await addTask(requireUser(event), idParam(event, 'Batch'), await readJson(event)))
);
