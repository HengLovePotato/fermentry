import { redirect } from '@sveltejs/kit';
import { todayIn } from '#lib/domain/dates.ts';
import { attempt, formValues } from '#lib/server/forms.ts';
import { userOrRedirect } from '#lib/server/guard.ts';
import { orError } from '#lib/server/load.ts';
import { deleteBatch, getBatch, updateBatch, vesselChoices } from '#lib/server/services/batches.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = userOrRedirect(event);
	const batch = await orError(() => getBatch(user, event.params.id));
	return {
		batch,
		vessels: batch.status === 'planned' ? await vesselChoices(user, todayIn(user.timeZone), 1) : []
	};
};

export const actions: Actions = {
	save: async (event) => {
		const user = userOrRedirect(event);
		const values = formValues(await event.request.formData());
		const patch: Record<string, string> = {};
		for (const key of [
			'name',
			'volumeLiters',
			'vesselId',
			'plannedStart',
			'og',
			'targetFg',
			'targetPh',
			'tempMinC',
			'tempMaxC',
			'notes'
		]) {
			if (key in values) patch[key] = values[key]!;
		}
		const result = await attempt(() => updateBatch(user, event.params.id, patch), values, 'save');
		if (!('id' in result)) return result;
		redirect(303, `/batches/${event.params.id}`);
	},
	delete: async (event) => {
		const user = userOrRedirect(event);
		const result = await attempt(
			async () => {
				await deleteBatch(user, event.params.id);
				return { ok: true as const };
			},
			{},
			'delete'
		);
		if (!('ok' in result)) return result;
		redirect(303, '/batches?view=all');
	}
};
