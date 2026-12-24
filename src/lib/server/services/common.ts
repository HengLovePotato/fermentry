/** Shared loaders and checks for the batch, vessel and reading services. */
import { and, eq, inArray, ne } from 'drizzle-orm';
import { diffDays, type IsoDay } from '#lib/domain/dates.ts';
import { VESSEL_HOLDING } from '#lib/domain/status.ts';
import {
	conflictMessage,
	effectiveBookings,
	findConflicts,
	nextFreeStart,
	type Booking
} from '#lib/domain/vessels.ts';
import { db, type Executor } from '#lib/server/db/index.ts';
import { batches, vessels, type Batch, type Vessel } from '#lib/server/db/schema.ts';
import { conflict, invalid, isExclusionViolation, notFound } from '#lib/server/errors.ts';

export async function ownedBatch(
	ex: Executor,
	userId: string,
	batchId: string,
	{ lock = false } = {}
): Promise<Batch> {
	const query = ex
		.select()
		.from(batches)
		.where(and(eq(batches.id, batchId), eq(batches.userId, userId)))
		.limit(1);
	const [batch] = lock ? await query.for('update') : await query;
	if (!batch) throw notFound('Batch');
	return batch;
}

export async function ownedVessel(ex: Executor, userId: string, vesselId: string): Promise<Vessel> {
	const [vessel] = await ex
		.select()
		.from(vessels)
		.where(and(eq(vessels.id, vesselId), eq(vessels.userId, userId)))
		.limit(1);
	if (!vessel) throw notFound('Vessel');
	return vessel;
}

/** A vessel a batch can move into: one of the user's, and not archived. 422 otherwise. */
export async function usableVessel(
	ex: Executor,
	userId: string,
	vesselId: string,
	field = 'vesselId'
): Promise<Vessel> {
	const [vessel] = await ex
		.select()
		.from(vessels)
		.where(and(eq(vessels.id, vesselId), eq(vessels.userId, userId)))
		.limit(1);
	if (!vessel)
		throw invalid('Choose one of your vessels.', { [field]: 'Choose one of your vessels.' });
	if (vessel.archivedAt) {
		throw invalid('That vessel is archived.', {
			[field]: 'That vessel is archived. Restore it first, or pick another.'
		});
	}
	return vessel;
}

/** Current bookings (batches holding a vessel) of one vessel or of all the user's vessels. */
export async function bookings(
	ex: Executor,
	where: { vesselId: string } | { userId: string }
): Promise<Booking[]> {
	const rows = await ex
		.select({
			batchId: batches.id,
			vesselId: batches.vesselId,
			from: batches.occupiedFrom,
			until: batches.occupiedUntil,
			batchName: batches.name,
			status: batches.status
		})
		.from(batches)
		.where(
			and(
				'vesselId' in where
					? eq(batches.vesselId, where.vesselId)
					: eq(batches.userId, where.userId),
				inArray(batches.status, [...VESSEL_HOLDING])
			)
		);
	return rows;
}

/**
 * Throws a 409 explaining the clash, with the next date the vessel is free for as long, when the
 * booking overlaps another batch in the same vessel. Running batches past their booked end count
 * as still in the vessel (see effectiveBookings).
 */
export async function assertBookable(
	ex: Executor,
	candidate: Booking,
	today: IsoDay,
	field = 'plannedStart'
): Promise<void> {
	const existing = effectiveBookings(await bookings(ex, { vesselId: candidate.vesselId }), today);
	const clashes = findConflicts(candidate, existing);
	if (clashes.length === 0) return;
	throw bookingConflict(candidate, existing, clashes, field);
}

function bookingConflict(
	candidate: Booking,
	existing: Booking[],
	clashes: Booking[],
	field: string
) {
	const length = Math.max(1, diffDays(candidate.from, candidate.until));
	const suggestion = nextFreeStart(
		candidate.vesselId,
		existing,
		candidate.from,
		length,
		candidate.batchId
	);
	const message = conflictMessage(clashes, suggestion);
	return conflict(
		message,
		{ [field]: message },
		{
			suggestedStart: suggestion,
			conflicts: clashes.map((c) => ({
				batchId: c.batchId,
				name: c.batchName,
				from: c.from,
				until: c.until,
				overrun: c.overrun ?? false
			}))
		}
	);
}

/**
 * Runs a write that may trip the exclusion constraint (a concurrent booking slipped in between
 * the check and the write) and reports it the same way as the check does.
 */
export async function withBookingGuard<T>(
	candidate: Booking,
	run: () => Promise<T>,
	field = 'plannedStart'
): Promise<T> {
	try {
		return await run();
	} catch (error) {
		if (isExclusionViolation(error, 'batches_vessel_no_overlap')) {
			const existing = await bookings(db(), { vesselId: candidate.vesselId });
			const clashes = findConflicts(candidate, existing);
			throw bookingConflict(
				candidate,
				existing,
				clashes.length ? clashes : existing.filter((b) => b.batchId !== candidate.batchId),
				field
			);
		}
		throw error;
	}
}

/** Largest volume among the batches holding a vessel (for capacity edits). */
export async function largestHoldingVolume(ex: Executor, vesselId: string, exceptBatchId?: string) {
	const rows = await ex
		.select({ volume: batches.volumeLiters })
		.from(batches)
		.where(
			and(
				eq(batches.vesselId, vesselId),
				inArray(batches.status, [...VESSEL_HOLDING]),
				exceptBatchId ? ne(batches.id, exceptBatchId) : undefined
			)
		);
	return rows.reduce((max, r) => Math.max(max, r.volume), 0);
}

export type { IsoDay };
