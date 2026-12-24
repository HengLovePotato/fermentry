import { error } from '@sveltejs/kit';
import { AppError } from '#lib/server/errors.ts';

/** Runs a service call in a load function, turning AppErrors into SvelteKit HTTP errors. */
export async function orError<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (e) {
		if (e instanceof AppError) error(e.status, { message: e.message, code: e.code });
		throw e;
	}
}
