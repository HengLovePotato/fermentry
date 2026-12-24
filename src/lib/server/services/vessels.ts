import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { addDays, todayIn, type IsoDay } from '#lib/domain/dates.ts';
import type { BatchKind, VesselKind } from '#lib/domain/kinds.ts';
import { VESSEL_HOLDING, type BatchStatus } from '#lib/domain/status.ts';
import {
	effectiveBookings,
	findConflicts,
	freeWindows,
	nextFreeStart,
	type FreeWindow
} from '#lib/domain/vessels.ts';
import { db } from '#lib/server/db/index.ts';
import { batches, vessels, type Vessel } from '#lib/server/db/schema.ts';
import { conflict, invalid, isUniqueViolation, parse } from '#lib/server/errors.ts';
import {
	availabilitySchema,
	boardSchema,
	vesselPatchSchema,
	vesselSchema
} from '#lib/server/validation.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';
import { bookings, largestHoldingVolume, ownedVessel } from '#lib/server/services/common.ts';

export interface BookingView {
	batchId: string;
	name: string;
	kind: BatchKind;
	status: BatchStatus;
	from: IsoDay;
	until: IsoDay;
	/** A running batch past its booked end: `until` is stretched to tomorrow. */
	overrun?: boolean;
}

/** Stretches running batches that are past their booked end (they are still in the vessel). */
function effective(list: BookingView[], today: IsoDay): BookingView[] {
	return effectiveBookings(
		list.map((b) => ({ ...b, vesselId: '' })),
		today
	).map(({ vesselId: _v, ...b }) => b as BookingView);
}

export interface VesselView {
	id: string;
	name: string;
	kind: VesselKind;
	capacityLiters: number;
	notes: string | null;
	archived: boolean;
	createdAt: string;
	/** The batch in the vessel today, if any. */
	current: BookingView | null;
	/** The next booking that starts after today. */
	next: BookingView | null;
	/** First day the vessel is free (today when it is free now). */
	freeFrom: IsoDay;
}

export interface VesselDetail extends VesselView {
	bookings: BookingView[];
	freeWindows: FreeWindow[];
	history: (BookingView & { finishedOn: IsoDay | null; packagedOn: IsoDay | null })[];
}

const NAME_TAKEN = { name: 'You already have a vessel with this name.' };

function toView(v: Vessel, stored: BookingView[], today: IsoDay): VesselView {
	const holding = effective(stored, today);
	const mine = holding.filter((b) => b.until > today).sort((a, b) => (a.from < b.from ? -1 : 1));
	const current = mine.find((b) => b.from <= today) ?? null;
	const next = mine.find((b) => b.from > today) ?? null;
	return {
		id: v.id,
		name: v.name,
		kind: v.kind,
		capacityLiters: v.capacityLiters,
		notes: v.notes,
		archived: v.archivedAt != null,
		createdAt: v.createdAt.toISOString(),
		current,
		next,
		freeFrom: nextFreeStart(
			v.id,
			mine.map((b) => ({ ...b, vesselId: v.id })),
			today,
			1
		)
	};
}

async function holdingFor(
	userId: string,
	vesselIds?: string[]
): Promise<Map<string, BookingView[]>> {
	const rows = await db()
		.select({
			vesselId: batches.vesselId,
			batchId: batches.id,
			name: batches.name,
			kind: batches.kind,
			status: batches.status,
			from: batches.occupiedFrom,
			until: batches.occupiedUntil
		})
		.from(batches)
		.where(
			and(
				eq(batches.userId, userId),
				inArray(batches.status, [...VESSEL_HOLDING]),
				vesselIds ? inArray(batches.vesselId, vesselIds) : undefined
			)
		)
		.orderBy(asc(batches.occupiedFrom));
	const map = new Map<string, BookingView[]>();
	for (const { vesselId, ...b } of rows) map.set(vesselId, [...(map.get(vesselId) ?? []), b]);
	return map;
}

export async function listVessels(
	user: PublicUser,
	{ archived = false }: { archived?: boolean } = {}
): Promise<VesselView[]> {
	const rows = await db()
		.select()
		.from(vessels)
		.where(
			and(
				eq(vessels.userId, user.id),
				archived ? isNotNull(vessels.archivedAt) : isNull(vessels.archivedAt)
			)
		)
		.orderBy(asc(sql`lower(${vessels.name})`));
	const holding = await holdingFor(user.id);
	const today = todayIn(user.timeZone);
	return rows.map((v) => toView(v, holding.get(v.id) ?? [], today));
}

export async function getVessel(user: PublicUser, vesselId: string): Promise<VesselDetail> {
	const vessel = await ownedVessel(db(), user.id, vesselId);
	const today = todayIn(user.timeZone);
	const holding = effective((await holdingFor(user.id, [vessel.id])).get(vessel.id) ?? [], today);
	const history = await db()
		.select({
			batchId: batches.id,
			name: batches.name,
			kind: batches.kind,
			status: batches.status,
			from: batches.occupiedFrom,
			until: batches.occupiedUntil,
			packagedOn: batches.packagedOn,
			finishedOn: batches.finishedOn
		})
		.from(batches)
		.where(
			and(
				eq(batches.vesselId, vessel.id),
				inArray(batches.status, ['packaged', 'completed', 'dumped'])
			)
		)
		.orderBy(desc(batches.occupiedUntil))
		.limit(12);
	return {
		...toView(vessel, holding, today),
		bookings: holding.filter((b) => b.until > today),
		freeWindows: freeWindows(
			vessel.id,
			holding.map((b) => ({ ...b, vesselId: vessel.id })),
			today,
			addDays(today, 120)
		),
		history
	};
}

export async function createVessel(user: PublicUser, input: unknown): Promise<VesselView> {
	const data = parse(vesselSchema, input);
	try {
		const [row] = await db()
			.insert(vessels)
			.values({ ...data, notes: data.notes ?? null, userId: user.id })
			.returning();
		return toView(row!, [], todayIn(user.timeZone));
	} catch (error) {
		if (isUniqueViolation(error, 'vessels_user_name_key')) {
			throw conflict('You already have a vessel with this name.', NAME_TAKEN);
		}
		throw error;
	}
}

export async function updateVessel(
	user: PublicUser,
	vesselId: string,
	input: unknown
): Promise<VesselView> {
	const data = parse(vesselPatchSchema, input);
	const vessel = await ownedVessel(db(), user.id, vesselId);
	const { archived, ...fields } = data;

	if (fields.capacityLiters !== undefined) {
		const largest = await largestHoldingVolume(db(), vessel.id);
		if (fields.capacityLiters < largest) {
			throw invalid('A batch in this vessel is bigger than that.', {
				capacityLiters: `A planned or running batch in this vessel holds ${largest} L.`
			});
		}
	}
	let archivedAt: Date | null | undefined;
	if (archived === true && !vessel.archivedAt) {
		const holding = await bookings(db(), { vesselId: vessel.id });
		if (holding.length > 0) {
			throw conflict(
				'This vessel still has planned or running batches. Move or finish them before archiving it.'
			);
		}
		archivedAt = new Date();
	} else if (archived === false) {
		archivedAt = null;
	}

	try {
		const [row] = await db()
			.update(vessels)
			.set({
				...fields,
				...(archivedAt !== undefined ? { archivedAt } : {}),
				updatedAt: new Date()
			})
			.where(eq(vessels.id, vessel.id))
			.returning();
		const holding = (await holdingFor(user.id, [vessel.id])).get(vessel.id) ?? [];
		return toView(row!, holding, todayIn(user.timeZone));
	} catch (error) {
		if (isUniqueViolation(error, 'vessels_user_name_key')) {
			throw conflict('You already have a vessel with this name.', NAME_TAKEN);
		}
		throw error;
	}
}

/** Deletes a vessel that has never held a batch; otherwise archiving keeps its history. */
export async function deleteVessel(user: PublicUser, vesselId: string): Promise<void> {
	const vessel = await ownedVessel(db(), user.id, vesselId);
	const [used] = await db()
		.select({ id: batches.id })
		.from(batches)
		.where(eq(batches.vesselId, vessel.id))
		.limit(1);
	if (used) {
		throw conflict('This vessel has batch history. Archive it instead, to keep the history.');
	}
	await db().delete(vessels).where(eq(vessels.id, vessel.id));
}

export interface Availability {
	vesselId: string;
	from: IsoDay;
	until: IsoDay;
	free: boolean;
	conflicts: { batchId: string; name: string | undefined; from: IsoDay; until: IsoDay }[];
	nextFreeStart: IsoDay;
}

/** Whether the vessel is free for `days` from `from` (default today), and when it next is. */
export async function vesselAvailability(
	user: PublicUser,
	vesselId: string,
	query: unknown
): Promise<Availability> {
	const { from: requested, days } = parse(availabilitySchema, query);
	const vessel = await ownedVessel(db(), user.id, vesselId);
	const from = requested ?? todayIn(user.timeZone);
	const until = addDays(from, days);
	const existing = effectiveBookings(
		await bookings(db(), { vesselId: vessel.id }),
		todayIn(user.timeZone)
	);
	const clashes = findConflicts({ batchId: '', vesselId: vessel.id, from, until }, existing);
	return {
		vesselId: vessel.id,
		from,
		until,
		free: clashes.length === 0 && !vessel.archivedAt,
		conflicts: clashes.map((c) => ({
			batchId: c.batchId,
			name: c.batchName,
			from: c.from,
			until: c.until
		})),
		nextFreeStart: nextFreeStart(vessel.id, existing, from, days)
	};
}

export interface BoardRow {
	vessel: Pick<VesselView, 'id' | 'name' | 'kind' | 'capacityLiters'>;
	bars: BookingView[];
}

export interface Board {
	from: IsoDay;
	to: IsoDay;
	today: IsoDay;
	rows: BoardRow[];
}

/** Every active vessel with the batches that overlap the window: the vessel board. */
export async function vesselBoard(user: PublicUser, query: unknown): Promise<Board> {
	const { from: requested, weeks } = parse(boardSchema, query);
	const today = todayIn(user.timeZone);
	const from = requested ?? addDays(today, -7);
	const to = addDays(from, weeks * 7);
	const list = await db()
		.select()
		.from(vessels)
		.where(and(eq(vessels.userId, user.id), isNull(vessels.archivedAt)))
		.orderBy(asc(sql`lower(${vessels.name})`));
	const bars = await db()
		.select({
			vesselId: batches.vesselId,
			batchId: batches.id,
			name: batches.name,
			kind: batches.kind,
			status: batches.status,
			from: batches.occupiedFrom,
			until: batches.occupiedUntil
		})
		.from(batches)
		.where(
			and(
				eq(batches.userId, user.id),
				lt(batches.occupiedFrom, to),
				gt(batches.occupiedUntil, from)
			)
		)
		.orderBy(asc(batches.occupiedFrom));
	return {
		from,
		to,
		today,
		rows: list.map((v) => ({
			vessel: { id: v.id, name: v.name, kind: v.kind, capacityLiters: v.capacityLiters },
			bars: effective(
				bars.filter((b) => b.vesselId === v.id).map(({ vesselId: _v, ...b }) => b),
				today
			)
		}))
	};
}
