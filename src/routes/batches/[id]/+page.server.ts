import { utcToZonedLocal, todayIn } from '#lib/domain/dates.ts';
import { holdsVessel } from '#lib/domain/status.ts';
import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import {
	getBatch,
	transitionBatch,
	updateBatch,
	vesselChoices
} from '#lib/server/services/batches.ts';
import { addReading, deleteReading } from '#lib/server/services/readings.ts';
import { addTask, deleteTask, updateTask } from '#lib/server/services/tasks.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	const batch = await orError(() => getBatch(user, event.params.id));
	const today = todayIn(user.timeZone);
	return {
		batch,
		today,
		nowLocal: utcToZonedLocal(new Date(), user.timeZone),
		// Racking targets, only needed while the batch can still move to conditioning.
		vessels: batch.allowedTransitions.includes('conditioning')
			? await vesselChoices(user, today, 1)
			: [],
		holdsVessel: holdsVessel(batch.status)
	};
};

const ok = { ok: true as const };

export const actions: Actions = {
	transition: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await transitionBatch(user, event.params.id, values);
				return ok;
			},
			values,
			'transition'
		);
		return 'ok' in result ? { form: 'transition', done: values.to } : result;
	},
	reading: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await addReading(user, event.params.id, values);
				return ok;
			},
			values,
			'reading'
		);
		return 'ok' in result ? { form: 'reading', saved: true } : result;
	},
	deleteReading: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		return attempt(
			async () => {
				await deleteReading(user, values.id ?? '');
				return ok;
			},
			values,
			'readings'
		);
	},
	task: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await addTask(user, event.params.id, values);
				return ok;
			},
			values,
			'task'
		);
		return 'ok' in result ? { form: 'task', saved: true } : result;
	},
	toggleTask: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		return attempt(
			async () => {
				await updateTask(user, values.id ?? '', { done: values.done === 'true' });
				return ok;
			},
			values,
			'tasks'
		);
	},
	deleteTask: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		return attempt(
			async () => {
				await deleteTask(user, values.id ?? '');
				return ok;
			},
			values,
			'tasks'
		);
	},
	extend: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const result = await attempt(
			async () => {
				await updateBatch(user, event.params.id, { expectedEnd: values.expectedEnd });
				return ok;
			},
			values,
			'extend'
		);
		return 'ok' in result ? { form: 'extend', saved: true } : result;
	}
};
