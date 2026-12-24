// See https://svelte.dev/docs/kit/types#app.d.ts
import type { PublicUser } from '#lib/server/services/auth.ts';

declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}
		interface Locals {
			user: PublicUser | null;
			/** Raw session token from the cookie or bearer header, when signed in. */
			sessionToken: string | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
