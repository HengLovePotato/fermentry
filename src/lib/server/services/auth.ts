import { and, eq, gt, lt, ne, sql } from 'drizzle-orm';
import { config } from '#lib/server/config.ts';
import { db } from '#lib/server/db/index.ts';
import { sessions, users, type User } from '#lib/server/db/schema.ts';
import { AppError, conflict, isUniqueViolation, parse, unauthorized } from '#lib/server/errors.ts';
import { dummyPasswordHash, hashPassword, verifyPassword } from '#lib/server/auth/password.ts';
import { generateSessionToken, hashToken } from '#lib/server/auth/tokens.ts';
import {
	loginSchema,
	passwordChangeSchema,
	profileSchema,
	registerSchema
} from '#lib/server/validation.ts';

const DAY_MS = 86_400_000;

export interface PublicUser {
	id: string;
	email: string;
	displayName: string;
	timeZone: string;
	createdAt: string;
}

export interface SessionResult {
	user: PublicUser;
	token: string;
	expiresAt: Date;
}

export function toPublicUser(u: User): PublicUser {
	return {
		id: u.id,
		email: u.email,
		displayName: u.displayName,
		timeZone: u.timeZone,
		createdAt: u.createdAt.toISOString()
	};
}

function ttlMs() {
	return config().SESSION_TTL_DAYS * DAY_MS;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
	const token = generateSessionToken();
	const expiresAt = new Date(Date.now() + ttlMs());
	await db()
		.insert(sessions)
		.values({ id: hashToken(token), userId, expiresAt });
	// Opportunistic clean-up of this user's expired sessions.
	await db()
		.delete(sessions)
		.where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
	return { token, expiresAt };
}

export async function register(input: unknown): Promise<SessionResult> {
	const data = parse(registerSchema, input);
	const passwordHash = await hashPassword(data.password);
	try {
		const [user] = await db()
			.insert(users)
			.values({
				email: data.email,
				displayName: data.displayName,
				passwordHash,
				timeZone: data.timeZone ?? 'UTC'
			})
			.returning();
		const session = await createSession(user!.id);
		return { user: toPublicUser(user!), ...session };
	} catch (error) {
		if (isUniqueViolation(error, 'users_email_lower_key')) {
			throw conflict('An account with this email already exists.', {
				email: 'This email is already registered.'
			});
		}
		throw error;
	}
}

export async function login(input: unknown): Promise<SessionResult> {
	const data = parse(loginSchema, input);
	const [user] = await db()
		.select()
		.from(users)
		.where(sql`lower(${users.email}) = ${data.email}`)
		.limit(1);
	const ok = await verifyPassword(data.password, user?.passwordHash ?? (await dummyPasswordHash()));
	if (!user || !ok) throw unauthorized('That email and password don’t match an account.');
	const session = await createSession(user.id);
	return { user: toPublicUser(user), ...session };
}

/**
 * Looks up a session by its raw token. Sliding expiry: when less than half the lifetime is left,
 * the session is extended and `renewed` tells the caller to refresh the cookie.
 */
export async function validateSession(
	token: string
): Promise<{ user: PublicUser; expiresAt: Date; renewed: boolean } | null> {
	if (!token || token.length > 100) return null;
	const id = hashToken(token);
	const [row] = await db()
		.select({ user: users, expiresAt: sessions.expiresAt })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
		.limit(1);
	if (!row) return null;

	let expiresAt = row.expiresAt;
	let renewed = false;
	if (expiresAt.getTime() - Date.now() < ttlMs() / 2) {
		expiresAt = new Date(Date.now() + ttlMs());
		await db().update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
		renewed = true;
	}
	return { user: toPublicUser(row.user), expiresAt, renewed };
}

export async function logout(token: string): Promise<void> {
	await db()
		.delete(sessions)
		.where(eq(sessions.id, hashToken(token)));
}

export async function getUser(userId: string): Promise<PublicUser> {
	const [user] = await db().select().from(users).where(eq(users.id, userId)).limit(1);
	if (!user) throw unauthorized();
	return toPublicUser(user);
}

export async function updateProfile(userId: string, input: unknown): Promise<PublicUser> {
	const data = parse(profileSchema, input);
	if (Object.keys(data).length === 0) return getUser(userId);
	const [user] = await db()
		.update(users)
		.set({ ...data, updatedAt: new Date() })
		.where(eq(users.id, userId))
		.returning();
	if (!user) throw unauthorized();
	return toPublicUser(user);
}

/** Changes the password and signs out every other session of this user. */
export async function changePassword(
	userId: string,
	currentToken: string | null,
	input: unknown
): Promise<void> {
	const data = parse(passwordChangeSchema, input);
	const [user] = await db().select().from(users).where(eq(users.id, userId)).limit(1);
	if (!user) throw unauthorized();
	if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
		throw new AppError(422, 'validation_failed', 'Your current password is not right.', {
			currentPassword: 'This doesn’t match your current password.'
		});
	}
	const passwordHash = await hashPassword(data.newPassword);
	await db().transaction(async (tx) => {
		await tx.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
		await tx
			.delete(sessions)
			.where(
				currentToken
					? and(eq(sessions.userId, userId), ne(sessions.id, hashToken(currentToken)))
					: eq(sessions.userId, userId)
			);
	});
}

/** Deletes the account and everything in it (cascades), after checking the password. */
export async function deleteAccount(userId: string, password: unknown): Promise<void> {
	const [user] = await db().select().from(users).where(eq(users.id, userId)).limit(1);
	if (!user) throw unauthorized();
	if (typeof password !== 'string' || !(await verifyPassword(password, user.passwordHash))) {
		throw new AppError(422, 'validation_failed', 'Your password is not right.', {
			password: 'Enter your password to confirm.'
		});
	}
	await db().delete(users).where(eq(users.id, userId));
}
