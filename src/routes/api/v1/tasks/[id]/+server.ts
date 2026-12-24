import { api, idParam, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { deleteTask, updateTask } from '#lib/server/services/tasks.ts';

/** Edit or tick off: `{ "done": true }`. */
export const PATCH = api(async (event) =>
	updateTask(requireUser(event), idParam(event, 'Task'), await readJson(event))
);

export const DELETE = api(async (event) => {
	await deleteTask(requireUser(event), idParam(event, 'Task'));
	return noContent();
});
