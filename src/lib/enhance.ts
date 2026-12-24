/**
 * Progressive enhancement for forms as a Svelte attachment: `<form {@attach enhanced()}>`.
 * Wraps SvelteKit's `enhance` action (actions are deprecated in favour of attachments).
 */
import { enhance, type SubmitFunction } from '$app/forms';
import { fromAction } from 'svelte/attachments';

type AnySubmit = SubmitFunction<
	Record<string, unknown> | undefined,
	Record<string, unknown> | undefined
>;

export function enhanced(submit?: AnySubmit) {
	return fromAction<HTMLFormElement, AnySubmit | undefined>(enhance, () => submit);
}

/** Tracks a pending flag while the form submits (for disabling the button). */
export function enhancedWithPending(
	setPending: (pending: boolean) => void
): ReturnType<typeof enhanced> {
	return enhanced(() => {
		setPending(true);
		return async ({ update }) => {
			await update();
			setPending(false);
		};
	});
}
