import { z } from 'zod';

export type ErrorCode =
	| 'bad_request'
	| 'validation_failed'
	| 'unauthorized'
	| 'not_found'
	| 'conflict'
	| 'invalid_transition'
	| 'rate_limited';

/** An error the API turns into a JSON response and forms turn into a message. */
export class AppError extends Error {
	constructor(
		readonly status: number,
		readonly code: ErrorCode,
		message: string,
		readonly fields?: Record<string, string>,
		/** Extra machine-readable facts, e.g. the suggested start date after a booking conflict. */
		readonly details?: Record<string, unknown>
	) {
		super(message);
		this.name = 'AppError';
	}
}

export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found.`);
export const conflict = (
	message: string,
	fields?: Record<string, string>,
	details?: Record<string, unknown>
) => new AppError(409, 'conflict', message, fields, details);
export const invalid = (message: string, fields: Record<string, string>) =>
	new AppError(422, 'validation_failed', message, fields);
export const unauthorized = (message = 'Sign in to continue.') =>
	new AppError(401, 'unauthorized', message);
export const badRequest = (message: string) => new AppError(400, 'bad_request', message);

/** Turns a Zod error into a 422 with one message per field (first issue wins). */
export function validationError(error: z.ZodError): AppError {
	const fields: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = issue.path.length ? issue.path.join('.') : '_';
		fields[key] ??= issue.message;
	}
	return new AppError(422, 'validation_failed', 'Some fields need attention.', fields);
}

/** Parses with a Zod schema, throwing a 422 AppError on failure. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
	const result = schema.safeParse(input);
	if (!result.success) throw validationError(result.error);
	return result.data;
}

/** PostgreSQL exclusion-constraint violation (two bookings of one vessel overlapping). */
export function isExclusionViolation(error: unknown, constraint?: string): boolean {
	const e = (error as { cause?: unknown })?.cause ?? error;
	const pgError = e as { code?: string; constraint?: string };
	return pgError?.code === '23P01' && (!constraint || pgError.constraint === constraint);
}

/** PostgreSQL unique-violation, possibly wrapped by Drizzle. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
	const e = (error as { cause?: unknown })?.cause ?? error;
	const pgError = e as { code?: string; constraint?: string };
	return pgError?.code === '23505' && (!constraint || pgError.constraint === constraint);
}
