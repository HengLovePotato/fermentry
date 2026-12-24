import { and, asc, eq } from 'drizzle-orm';
import { isLocalDateTime, zonedLocalToUtc } from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { batches, readings } from '#lib/server/db/schema.ts';
import { conflict, invalid, notFound, parse } from '#lib/server/errors.ts';
import { readingSchema } from '#lib/server/validation.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';
import { toReading, type ReadingView } from '#lib/server/services/batches.ts';
import { ownedBatch } from '#lib/server/services/common.ts';

/** Clock skew allowed for "now" readings sent from a phone. */
const FUTURE_SLACK_MS = 5 * 60 * 1000;

export async function listReadings(user: PublicUser, batchId: string): Promise<ReadingView[]> {
	const batch = await ownedBatch(db(), user.id, batchId);
	const rows = await db()
		.select()
		.from(readings)
		.where(eq(readings.batchId, batch.id))
		.orderBy(asc(readings.takenAt));
	return rows.map(toReading);
}

/**
 * Logs a reading. `takenAt` may be an ISO instant or a wall-clock time in the brewer's time zone
 * (what a datetime-local field sends); it defaults to now.
 */
export async function addReading(
	user: PublicUser,
	batchId: string,
	input: unknown,
	now: Date = new Date()
): Promise<ReadingView> {
	const data = parse(readingSchema, input);
	const batch = await ownedBatch(db(), user.id, batchId);
	if (batch.status === 'completed' || batch.status === 'dumped') {
		throw conflict('This batch is finished, so it takes no more readings.');
	}
	const takenAt = !data.takenAt
		? now
		: isLocalDateTime(data.takenAt)
			? zonedLocalToUtc(data.takenAt, user.timeZone)
			: new Date(data.takenAt);
	if (takenAt.getTime() > now.getTime() + FUTURE_SLACK_MS) {
		throw invalid('That time is in the future.', { takenAt: 'That time is in the future.' });
	}
	const [row] = await db()
		.insert(readings)
		.values({
			batchId: batch.id,
			takenAt,
			gravity: data.gravity ?? null,
			ph: data.ph ?? null,
			temperatureC: data.temperatureC ?? null,
			note: data.note ?? null
		})
		.returning();
	await db().update(batches).set({ updatedAt: new Date() }).where(eq(batches.id, batch.id));
	return toReading(row!);
}

export async function deleteReading(user: PublicUser, readingId: string): Promise<void> {
	const [row] = await db()
		.select({ id: readings.id })
		.from(readings)
		.innerJoin(batches, eq(batches.id, readings.batchId))
		.where(and(eq(readings.id, readingId), eq(batches.userId, user.id)))
		.limit(1);
	if (!row) throw notFound('Reading');
	await db().delete(readings).where(eq(readings.id, row.id));
}
