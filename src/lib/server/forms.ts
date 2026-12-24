/** Helpers for form actions: run a service call and turn AppErrors into `fail(...)` data. */
import { fail, type ActionFailure } from '@sveltejs/kit';
import { AppError } from '#lib/server/errors.ts';

export interface FormFailure {
	message: string;
	errors: Record<string, string>;
	values: Record<string, unknown>;
	/** Which form on the page failed, when a page has several. */
	form?: string;
	details?: Record<string, unknown>;
}

export async function attempt<T>(
	run: () => Promise<T>,
	values: Record<string, unknown> = {},
	form?: string
): Promise<T | ActionFailure<FormFailure>> {
	try {
		return await run();
	} catch (error) {
		if (error instanceof AppError) {
			return fail(error.status, {
				message: error.message,
				errors: error.fields ?? {},
				values,
				...(form ? { form } : {}),
				...(error.details ? { details: error.details } : {})
			});
		}
		throw error;
	}
}

/** FormData → plain object of strings (files ignored). Passwords are never echoed back. */
export function formValues(data: FormData): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of data) if (typeof value === 'string') out[key] = value;
	return out;
}

export function withoutSecrets(values: Record<string, string>): Record<string, string> {
	const copy = { ...values };
	for (const key of Object.keys(copy)) if (/password/i.test(key)) delete copy[key];
	return copy;
}

/** Reads repeated rows named `<prefix>.<i>.<field>` (e.g. `steps.0.title`) into an array. */
export function rowsFromForm(
	values: Record<string, string>,
	prefix: string
): Record<string, string>[] {
	const rows = new Map<number, Record<string, string>>();
	const pattern = new RegExp(`^${prefix}\\.(\\d+)\\.(\\w+)$`);
	for (const [key, value] of Object.entries(values)) {
		const match = key.match(pattern);
		if (!match) continue;
		const index = Number(match[1]);
		rows.set(index, { ...rows.get(index), [match[2]!]: value });
	}
	return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row);
}

/** Recipe form → API shape: steps from repeated rows, blank rows dropped. */
export function recipeFromForm(data: FormData) {
	const values = formValues(data);
	const steps = rowsFromForm(values, 'steps')
		.filter((s) => (s.title ?? '').trim() !== '' || (s.notes ?? '').trim() !== '')
		.map((s) => ({ dayOffset: s.dayOffset ?? '', title: s.title ?? '', notes: s.notes ?? '' }));
	const input: Record<string, unknown> = { ...values, steps };
	for (const key of Object.keys(input)) if (key.startsWith('steps.')) delete input[key];
	return { input, values, steps };
}
