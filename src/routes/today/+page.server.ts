import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { today } from '#lib/server/services/dashboard.ts';
import { updateTask } from '#lib/server/services/tasks.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	return { board: await today(user) };
};

export const actions: Actions = {
	toggleTask: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		return attempt(
			async () => {
				await updateTask(user, values.id ?? '', { done: values.done === 'true' });
				return { ok: true };
			},
			values,
			'task'
		);
	}
};
