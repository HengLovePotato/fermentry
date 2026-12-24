/**
 * Vessel bookings. A batch that holds a vessel books it for the half-open range of days
 * [from, until): it moves in on `from` and the vessel is free again on `until`. Two bookings of
 * one vessel may not overlap; a batch ending on the day another starts is fine (clean, refill).
 *
 * The same rule is enforced in PostgreSQL by an exclusion constraint (see docs/DATABASE.md), so
 * these functions exist to explain conflicts and suggest dates, not as the only line of defence.
 */
import { addDays, diffDays, maxDay, type IsoDay } from './dates.ts';
import { KINDS, type BatchKind } from './kinds.ts';
import { IN_PROGRESS, type BatchStatus } from './status.ts';

export interface Booking {
	batchId: string;
	vesselId: string;
	from: IsoDay;
	until: IsoDay;
	/** For messages. */
	batchName?: string;
	status?: BatchStatus;
	/** Set by effectiveBookings when a running batch is past its booked end. */
	overrun?: boolean;
}

export const MIN_DURATION_DAYS = 1;
export const MAX_DURATION_DAYS = 730;

/**
 * Bookings as they are in the real world today: a fermenting or conditioning batch that is past
 * its booked end is still in the vessel, so it holds the vessel until at least tomorrow.
 */
export function effectiveBookings<T extends Booking>(bookings: readonly T[], today: IsoDay): T[] {
	return bookings.map((b) =>
		b.status && IN_PROGRESS.includes(b.status) && b.until <= today
			? { ...b, until: addDays(today, 1), overrun: true }
			: b
	);
}

export function overlaps(a: Pick<Booking, 'from' | 'until'>, b: Pick<Booking, 'from' | 'until'>) {
	return a.from < b.until && b.from < a.until;
}

/** Bookings of the same vessel (other batches) that overlap the candidate. */
export function findConflicts(candidate: Booking, bookings: readonly Booking[]): Booking[] {
	return bookings
		.filter(
			(b) =>
				b.vesselId === candidate.vesselId &&
				b.batchId !== candidate.batchId &&
				overlaps(candidate, b)
		)
		.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/**
 * The earliest day on or after `earliest` when the vessel is free for `durationDays` in a row,
 * ignoring `ignoreBatchId` (the batch being moved). Always terminates: after the last booking the
 * vessel is free forever.
 */
export function nextFreeStart(
	vesselId: string,
	bookings: readonly Booking[],
	earliest: IsoDay,
	durationDays: number,
	ignoreBatchId?: string
): IsoDay {
	const mine = bookings
		.filter((b) => b.vesselId === vesselId && b.batchId !== ignoreBatchId)
		.sort((a, b) => (a.from < b.from ? -1 : 1));
	let start = earliest;
	for (const b of mine) {
		const candidate = { from: start, until: addDays(start, durationDays) };
		if (overlaps(candidate, b)) start = maxDay(start, b.until);
	}
	return start;
}

export interface FreeWindow {
	from: IsoDay;
	/** null = free from then on. */
	until: IsoDay | null;
	days: number | null;
}

/** Free gaps of a vessel between `from` and `to` (exclusive), for the vessel board. */
export function freeWindows(
	vesselId: string,
	bookings: readonly Booking[],
	from: IsoDay,
	to: IsoDay
): FreeWindow[] {
	const mine = bookings
		.filter((b) => b.vesselId === vesselId && b.until > from && b.from < to)
		.sort((a, b) => (a.from < b.from ? -1 : 1));
	const windows: FreeWindow[] = [];
	let cursor = from;
	for (const b of mine) {
		if (b.from > cursor)
			windows.push({ from: cursor, until: b.from, days: diffDays(cursor, b.from) });
		cursor = maxDay(cursor, b.until);
	}
	if (cursor < to) windows.push({ from: cursor, until: null, days: null });
	return windows;
}

export type CapacityCheck =
	{ ok: true; warning: string | null; fill: number } | { ok: false; message: string; fill: number };

/** A batch must fit the vessel; past the kind's headspace it is allowed with a warning. */
export function checkCapacity(
	volumeLiters: number,
	capacityLiters: number,
	kind: BatchKind
): CapacityCheck {
	const fill = volumeLiters / capacityLiters;
	if (volumeLiters > capacityLiters) {
		return {
			ok: false,
			fill,
			message: `${fmtLiters(volumeLiters)} won’t fit in a ${fmtLiters(capacityLiters)} vessel.`
		};
	}
	const headspace = KINDS[kind].headspace;
	const warning =
		fill > 1 - headspace
			? `That fills the vessel to ${Math.round(fill * 100)}%. ${KINDS[kind].label} usually wants about ${Math.round(headspace * 100)}% headspace.`
			: null;
	return { ok: true, warning, fill };
}

function fmtLiters(l: number) {
	return `${Number.isInteger(l) ? l : l.toFixed(1)} L`;
}

/** The message shown when a booking collides, with the next date that would work. */
export function conflictMessage(conflicts: readonly Booking[], suggestion: IsoDay): string {
	const first = conflicts[0];
	const who = first?.batchName ? `“${first.batchName}”` : 'another batch';
	if (first?.overrun) {
		return `${who} is still in this vessel, past its expected end. It is next free for that long from ${suggestion} at the earliest.`;
	}
	const when = first ? ` (${first.from} → ${first.until})` : '';
	return `This vessel is booked by ${who}${when}. It is next free for that long from ${suggestion}.`;
}
