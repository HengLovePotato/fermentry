import { redirect, type RequestEvent } from '@sveltejs/kit';
import type { PublicUser } from '#lib/server/services/auth.ts';

/** For page loads and actions: the signed-in user, or a redirect to sign in. */
export function userOrRedirect(event: Pick<RequestEvent, 'locals' | 'url'>): PublicUser {
	if (!event.locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
	}
	return event.locals.user;
}
