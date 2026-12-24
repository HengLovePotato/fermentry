import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { addDays, diffDays, maxDay, todayIn, type IsoDay } from '#lib/domain/dates.ts';
import { KINDS, type BatchKind } from '#lib/domain/kinds.ts';
import { progress, type BatchProgress } from '#lib/domain/readings.ts';
import { dayNumber, dueOn } from '#lib/domain/schedule.ts';
import {
	BATCH_STATUSES,
	IN_PROGRESS,
	TRANSITIONS,
	checkTransition,
	holdsVessel,
	type BatchStatus
} from '#lib/domain/status.ts';
import { checkCapacity, nextFreeStart } from '#lib/domain/vessels.ts';
import { db, type Executor } from '#lib/server/db/index.ts';
import {
	batchEvents,
	batchTasks,
	batches,
	readings,
	recipes,
	vessels,
	type Batch,
	type BatchEvent,
	type BatchTask,
	type ReadingRow
} from '#lib/server/db/schema.ts';
import { AppError, conflict, invalid, parse } from '#lib/server/errors.ts';
import {
	batchListSchema,
	batchPatchSchema,
	batchSchema,
	transitionSchema
} from '#lib/server/validation.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';
import {
	assertBookable,
	bookings,
	ownedBatch,
	usableVessel,
	withBookingGuard
} from '#lib/server/services/common.ts';
import { stepsOf } from '#lib/server/services/recipes.ts';

export const DEFAULT_DURATION_DAYS = 14;

export interface BatchSummary {
	id: string;
	name: string;
	kind: BatchKind;
	status: BatchStatus;
	vessel: { id: string; name: string; capacityLiters: number };
	recipe: { id: string; name: string } | null;
	volumeLiters: number;
	plannedStart: IsoDay;
	startedOn: IsoDay | null;
	packagedOn: IsoDay | null;
	finishedOn: IsoDay | null;
	/** The vessel booking, [from, until). */
	booking: { from: IsoDay; until: IsoDay };
	og: number | null;
	targetFg: number | null;
	targetPh: number | null;
	tempMinC: number | null;
	tempMaxC: number | null;
	notes: string | null;
	/** Days since the batch started (0 on the start day), or null before it starts. */
	day: number | null;
	createdAt: string;
	updatedAt: string;
}

export interface TaskView {
	id: string;
	dayOffset: number;
	dueOn: IsoDay;
	title: string;
	notes: string | null;
	done: boolean;
	doneAt: string | null;
}

export interface ReadingView {
	id: string;
	takenAt: string;
	gravity: number | null;
	ph: number | null;
	temperatureC: number | null;
	note: string | null;
}

export interface EventView {
	id: string;
	from: BatchStatus | null;
	to: BatchStatus;
	on: IsoDay;
	note: string | null;
	fromVessel: string | null;
	toVessel: string | null;
	at: string;
}

export interface BatchDetail extends BatchSummary {
	tasks: TaskView[];
	readings: ReadingView[];
	events: EventView[];
	progress: BatchProgress;
	allowedTransitions: BatchStatus[];
	warnings: string[];
}

type Joined = { batch: Batch; vesselName: string; capacity: number; recipeName: string | null };

const summarySelect = {
	batch: batches,
	vesselName: vessels.name,
	capacity: vessels.capacityLiters,
	recipeName: recipes.name
};

function toSummary(
	{ batch: b, vesselName, capacity, recipeName }: Joined,
	today: IsoDay
): BatchSummary {
	return {
		id: b.id,
		name: b.name,
		kind: b.kind,
		status: b.status,
		vessel: { id: b.vesselId, name: vesselName, capacityLiters: capacity },
		recipe: b.recipeId && recipeName ? { id: b.recipeId, name: recipeName } : null,
		volumeLiters: b.volumeLiters,
		plannedStart: b.plannedStart,
		startedOn: b.startedOn,
		packagedOn: b.packagedOn,
		finishedOn: b.finishedOn,
		booking: { from: b.occupiedFrom, until: b.occupiedUntil },
		og: b.og,
		targetFg: b.targetFg,
		targetPh: b.targetPh,
		tempMinC: b.tempMinC,
		tempMaxC: b.tempMaxC,
		notes: b.notes,
		day: b.status === 'planned' ? null : dayNumber(b.startedOn, b.finishedOn ?? today),
		createdAt: b.createdAt.toISOString(),
		updatedAt: b.updatedAt.toISOString()
	};
}

export const toTask = (b: Pick<Batch, 'plannedStart' | 'startedOn'>, t: BatchTask): TaskView => ({
	id: t.id,
	dayOffset: t.dayOffset,
	dueOn: dueOn(b, t.dayOffset),
	title: t.title,
	notes: t.notes,
	done: t.doneAt != null,
	doneAt: t.doneAt?.toISOString() ?? null
});

export const toReading = (r: ReadingRow): ReadingView => ({
	id: r.id,
	takenAt: r.takenAt.toISOString(),
	gravity: r.gravity,
	ph: r.ph,
	temperatureC: r.temperatureC,
	note: r.note
});

export function batchProgress(b: Batch, rows: readonly ReadingRow[]): BatchProgress {
	return progress({
		readings: rows,
		og: b.og,
		targetFg: b.targetFg,
		targetPh: b.targetPh,
		tempMinC: b.tempMinC,
		tempMaxC: b.tempMaxC,
		tracksGravity: KINDS[b.kind].tracksGravity,
		tracksPh: KINDS[b.kind].tracksPh
	});
}

const VIEWS: Record<string, readonly BatchStatus[]> = {
	active: IN_PROGRESS,
	planned: ['planned'],
	finished: ['packaged', 'completed', 'dumped'],
	all: BATCH_STATUSES
};

export async function listBatches(user: PublicUser, query: unknown = {}): Promise<BatchSummary[]> {
	const { view } = parse(batchListSchema, query);
	const rows = await db()
		.select(summarySelect)
		.from(batches)
		.innerJoin(vessels, eq(vessels.id, batches.vesselId))
		.leftJoin(recipes, eq(recipes.id, batches.recipeId))
		.where(and(eq(batches.userId, user.id), inArray(batches.status, [...VIEWS[view]!])))
		.orderBy(
			view === 'finished'
				? desc(sql`coalesce(${batches.finishedOn}, ${batches.packagedOn})`)
				: asc(batches.occupiedFrom),
			asc(batches.name)
		);
	const today = todayIn(user.timeZone);
	return rows.map((r) => toSummary(r, today));
}

async function joined(ex: Executor, userId: string, batchId: string): Promise<Joined> {
	const [row] = await ex
		.select(summarySelect)
		.from(batches)
		.innerJoin(vessels, eq(vessels.id, batches.vesselId))
		.leftJoin(recipes, eq(recipes.id, batches.recipeId))
		.where(and(eq(batches.id, batchId), eq(batches.userId, userId)))
		.limit(1);
	if (!row) throw new AppError(404, 'not_found', 'Batch not found.');
	return row;
}

function warningsFor(
	summary: BatchSummary,
	prog: BatchProgress,
	today: IsoDay,
	nextInVessel: { name: string; from: IsoDay } | null
): string[] {
	const out: string[] = [];
	if (holdsVessel(summary.status)) {
		const capacity = checkCapacity(
			summary.volumeLiters,
			summary.vessel.capacityLiters,
			summary.kind
		);
		if (capacity.ok && capacity.warning) out.push(capacity.warning);
	}
	if (summary.status === 'planned' && summary.plannedStart < today) {
		out.push(`This batch was due to start on ${summary.plannedStart}. Start it, or move the date.`);
	}
	if (IN_PROGRESS.includes(summary.status) && summary.booking.until <= today) {
		const next = nextInVessel
			? ` “${nextInVessel.name}” is booked into ${summary.vessel.name} from ${nextInVessel.from}.`
			: '';
		out.push(
			`Past its expected end (${summary.booking.until}). Extend the booking or package it.${next}`
		);
	}
	if (prog.temperatureAlerts > 0) {
		const range = `${summary.tempMinC ?? '–'}–${summary.tempMaxC ?? '–'} °C`;
		out.push(
			`${prog.temperatureAlerts} reading${prog.temperatureAlerts === 1 ? ' was' : 's were'} outside ${range}.`
		);
	}
	return out;
}

export async function getBatch(user: PublicUser, batchId: string): Promise<BatchDetail> {
	const row = await joined(db(), user.id, batchId);
	const b = row.batch;
	const today = todayIn(user.timeZone);
	const [taskRows, readingRows, eventRows, nextRows] = await Promise.all([
		db()
			.select()
			.from(batchTasks)
			.where(eq(batchTasks.batchId, b.id))
			.orderBy(asc(batchTasks.dayOffset), asc(batchTasks.position), asc(batchTasks.createdAt)),
		db().select().from(readings).where(eq(readings.batchId, b.id)).orderBy(asc(readings.takenAt)),
		db()
			.select()
			.from(batchEvents)
			.where(eq(batchEvents.batchId, b.id))
			.orderBy(asc(batchEvents.createdAt)),
		db()
			.select({ name: batches.name, from: batches.occupiedFrom })
			.from(batches)
			.where(
				and(
					eq(batches.vesselId, b.vesselId),
					eq(batches.status, 'planned'),
					sql`${batches.id} <> ${b.id}`,
					sql`${batches.occupiedFrom} >= ${b.occupiedFrom}`
				)
			)
			.orderBy(asc(batches.occupiedFrom))
			.limit(1)
	]);
	const vesselNames = await vesselNameMap(user.id, eventRows);
	const summary = toSummary(row, today);
	const prog = batchProgress(b, readingRows);
	return {
		...summary,
		tasks: taskRows.map((t) => toTask(b, t)),
		readings: readingRows.map(toReading),
		events: eventRows.map((e) => toEvent(e, vesselNames)),
		progress: prog,
		allowedTransitions: [...TRANSITIONS[b.status]],
		warnings: warningsFor(summary, prog, today, nextRows[0] ?? null)
	};
}

async function vesselNameMap(userId: string, events: BatchEvent[]) {
	const ids = [
		...new Set(
			events.flatMap((e) => [e.fromVesselId, e.toVesselId]).filter((x): x is string => !!x)
		)
	];
	if (ids.length === 0) return new Map<string, string>();
	const rows = await db()
		.select({ id: vessels.id, name: vessels.name })
		.from(vessels)
		.where(and(eq(vessels.userId, userId), inArray(vessels.id, ids)));
	return new Map(rows.map((r) => [r.id, r.name]));
}

const toEvent = (e: BatchEvent, names: Map<string, string>): EventView => ({
	id: e.id,
	from: e.fromStatus,
	to: e.toStatus,
	on: e.happenedOn,
	note: e.note,
	fromVessel: e.fromVesselId ? (names.get(e.fromVesselId) ?? null) : null,
	toVessel: e.toVesselId ? (names.get(e.toVesselId) ?? null) : null,
	at: e.createdAt.toISOString()
});

function capacityOrFail(volume: number, capacity: number, kind: BatchKind, field = 'volumeLiters') {
	const check = checkCapacity(volume, capacity, kind);
	if (!check.ok) throw invalid(check.message, { [field]: check.message });
}

export async function createBatch(user: PublicUser, input: unknown): Promise<BatchDetail> {
	const data = parse(batchSchema, input);
	const today = todayIn(user.timeZone);
	const vessel = await usableVessel(db(), user.id, data.vesselId);

	let recipe: typeof recipes.$inferSelect | undefined;
	if (data.recipeId) {
		[recipe] = await db()
			.select()
			.from(recipes)
			.where(and(eq(recipes.id, data.recipeId), eq(recipes.userId, user.id)))
			.limit(1);
		if (!recipe)
			throw invalid('Choose one of your recipes.', { recipeId: 'Choose one of your recipes.' });
	}
	const kind = data.kind ?? recipe?.kind;
	if (!kind)
		throw invalid('Choose what it ferments.', {
			kind: 'Choose what it ferments, or pick a recipe.'
		});
	capacityOrFail(data.volumeLiters, vessel.capacityLiters, kind);

	const duration = data.durationDays ?? recipe?.durationDays ?? DEFAULT_DURATION_DAYS;
	const from = data.plannedStart;
	const until = addDays(from, duration);
	const candidate = { batchId: '', vesselId: vessel.id, from, until };
	await assertBookable(db(), candidate);

	const steps = recipe ? await stepsOf(recipe.id) : [];
	const id = await withBookingGuard(candidate, () =>
		db().transaction(async (tx) => {
			const [row] = await tx
				.insert(batches)
				.values({
					userId: user.id,
					recipeId: recipe?.id ?? null,
					vesselId: vessel.id,
					name: data.name,
					kind,
					volumeLiters: data.volumeLiters,
					plannedStart: from,
					occupiedFrom: from,
					occupiedUntil: until,
					og: data.og ?? null,
					targetFg: data.targetFg !== undefined ? data.targetFg : (recipe?.targetFg ?? null),
					targetPh: data.targetPh !== undefined ? data.targetPh : (recipe?.targetPh ?? null),
					tempMinC: data.tempMinC !== undefined ? data.tempMinC : (recipe?.tempMinC ?? null),
					tempMaxC: data.tempMaxC !== undefined ? data.tempMaxC : (recipe?.tempMaxC ?? null),
					notes: data.notes ?? null
				})
				.returning({ id: batches.id });
			const batchId = row!.id;
			if (steps.length) {
				await tx.insert(batchTasks).values(
					steps.map((s) => ({
						batchId,
						dayOffset: s.dayOffset,
						title: s.title,
						notes: s.notes,
						position: s.position
					}))
				);
			}
			await tx.insert(batchEvents).values({
				batchId,
				fromStatus: null,
				toStatus: 'planned',
				happenedOn: today,
				toVesselId: vessel.id
			});
			return batchId;
		})
	);
	return getBatch(user, id);
}

export async function updateBatch(
	user: PublicUser,
	batchId: string,
	input: unknown
): Promise<BatchDetail> {
	const data = parse(batchPatchSchema, input);
	const { vesselId, plannedStart, expectedEnd, ...plain } = data;

	await db().transaction(async (tx) => {
		const b = await ownedBatch(tx, user.id, batchId, { lock: true });
		const set: Partial<typeof batches.$inferInsert> = {};

		// Order checks against the stored values the patch does not replace.
		const og = plain.og !== undefined ? plain.og : b.og;
		const fg = plain.targetFg !== undefined ? plain.targetFg : b.targetFg;
		if (og != null && fg != null && fg >= og) {
			throw invalid('The final gravity has to be below the original gravity.', {
				targetFg: 'The final gravity has to be below the original gravity.'
			});
		}
		const tMin = plain.tempMinC !== undefined ? plain.tempMinC : b.tempMinC;
		const tMax = plain.tempMaxC !== undefined ? plain.tempMaxC : b.tempMaxC;
		if (tMin != null && tMax != null && tMin > tMax) {
			throw invalid('The highest temperature can’t be below the lowest.', {
				tempMaxC: 'The highest temperature can’t be below the lowest.'
			});
		}

		if (b.status !== 'planned' && (vesselId !== undefined || plannedStart !== undefined)) {
			if (
				(vesselId ?? b.vesselId) !== b.vesselId ||
				(plannedStart ?? b.plannedStart) !== b.plannedStart
			) {
				throw conflict(
					'Only a planned batch can change vessel or start date. Rack it into another vessel when conditioning instead.'
				);
			}
		}
		if (expectedEnd !== undefined && !holdsVessel(b.status)) {
			throw conflict('This batch no longer holds a vessel, so its expected end is history.');
		}

		let targetVessel: { id: string; capacityLiters: number };
		if (vesselId !== undefined && vesselId !== b.vesselId) {
			targetVessel = await usableVessel(tx, user.id, vesselId);
			set.vesselId = vesselId;
		} else {
			const [v] = await tx.select().from(vessels).where(eq(vessels.id, b.vesselId));
			targetVessel = v!;
		}

		const volume = plain.volumeLiters ?? b.volumeLiters;
		if (holdsVessel(b.status) && (plain.volumeLiters !== undefined || set.vesselId)) {
			capacityOrFail(volume, targetVessel.capacityLiters, b.kind);
		}

		let from = b.occupiedFrom;
		let until = b.occupiedUntil;
		if (plannedStart !== undefined && plannedStart !== b.plannedStart) {
			const length = diffDays(b.occupiedFrom, b.occupiedUntil);
			from = plannedStart;
			until = addDays(plannedStart, length);
			set.plannedStart = plannedStart;
		}
		if (expectedEnd !== undefined) {
			if (expectedEnd <= from) {
				throw invalid('The expected end has to be after the start.', {
					expectedEnd: `Pick a day after ${from}.`
				});
			}
			until = expectedEnd;
		}
		const moved = from !== b.occupiedFrom || until !== b.occupiedUntil || set.vesselId;
		const candidate = { batchId: b.id, vesselId: targetVessel.id, from, until };
		if (moved && holdsVessel(b.status)) {
			await assertBookable(
				tx,
				candidate,
				expectedEnd !== undefined ? 'expectedEnd' : 'plannedStart'
			);
			set.occupiedFrom = from;
			set.occupiedUntil = until;
		}

		const values = { ...set };
		for (const [key, value] of Object.entries(plain)) {
			if (value !== undefined) (values as Record<string, unknown>)[key] = value;
		}
		if (Object.keys(values).length === 0) return;
		await withBookingGuard(candidate, () =>
			tx
				.update(batches)
				.set({ ...values, updatedAt: new Date() })
				.where(eq(batches.id, b.id))
		);
	});
	return getBatch(user, batchId);
}

export async function deleteBatch(user: PublicUser, batchId: string): Promise<void> {
	const b = await ownedBatch(db(), user.id, batchId);
	await db().delete(batches).where(eq(batches.id, b.id));
}

/**
 * Moves a batch through its lifecycle (see src/lib/domain/status.ts). The row is locked for the
 * duration, the guards are checked against fresh data, the booking is re-checked when it moves,
 * and an event row records the change.
 */
export async function transitionBatch(
	user: PublicUser,
	batchId: string,
	input: unknown
): Promise<BatchDetail> {
	const data = parse(transitionSchema, input);
	const today = todayIn(user.timeZone);
	const on = data.on ?? today;

	await db().transaction(async (tx) => {
		const b = await ownedBatch(tx, user.id, batchId, { lock: true });
		const [{ n: gravityReadings } = { n: 0 }] = await tx
			.select({ n: sql<number>`count(*)::int` })
			.from(readings)
			.where(and(eq(readings.batchId, b.id), isNotNull(readings.gravity)));

		const problems = checkTransition(
			{
				status: b.status,
				kind: b.kind,
				plannedStart: b.plannedStart,
				startedOn: b.startedOn,
				packagedOn: b.packagedOn,
				occupiedFrom: b.occupiedFrom,
				gravityReadings,
				today
			},
			{ to: data.to, on, note: data.note, vesselId: data.vesselId }
		);
		const blocking = problems.find((p) => p.field === 'to');
		if (blocking)
			throw new AppError(409, 'invalid_transition', blocking.message, { to: blocking.message });
		if (problems.length) {
			throw invalid(
				problems[0]!.message,
				Object.fromEntries(problems.map((p) => [p.field, p.message]))
			);
		}

		const set: Partial<typeof batches.$inferInsert> = { status: data.to, updatedAt: new Date() };
		let toVesselId: string | null = null;
		let candidate = {
			batchId: b.id,
			vesselId: b.vesselId,
			from: b.occupiedFrom,
			until: b.occupiedUntil
		};

		switch (data.to) {
			case 'fermenting': {
				const length = Math.max(1, diffDays(b.occupiedFrom, b.occupiedUntil));
				candidate = { ...candidate, from: on, until: addDays(on, length) };
				set.startedOn = on;
				break;
			}
			case 'conditioning': {
				if (data.vesselId && data.vesselId !== b.vesselId) {
					const target = await usableVessel(tx, user.id, data.vesselId);
					capacityOrFail(b.volumeLiters, target.capacityLiters, b.kind, 'vesselId');
					toVesselId = target.id;
					candidate = {
						...candidate,
						vesselId: target.id,
						from: on,
						until: maxDay(b.occupiedUntil, addDays(on, 1))
					};
					set.vesselId = target.id;
				}
				break;
			}
			case 'packaged':
				set.packagedOn = on;
				candidate = { ...candidate, until: maxDay(b.occupiedFrom, on) };
				break;
			case 'completed':
				set.finishedOn = on;
				break;
			case 'dumped':
				set.finishedOn = on;
				candidate = { ...candidate, until: maxDay(b.occupiedFrom, on) };
				break;
		}

		if (holdsVessel(data.to)) {
			const field = data.to === 'conditioning' ? 'vesselId' : 'on';
			await assertBookable(tx, candidate, field);
		}
		set.occupiedFrom = candidate.from;
		set.occupiedUntil = candidate.until;

		await withBookingGuard(candidate, () =>
			tx.update(batches).set(set).where(eq(batches.id, b.id))
		);
		await tx.insert(batchEvents).values({
			batchId: b.id,
			fromStatus: b.status,
			toStatus: data.to,
			happenedOn: on,
			note: data.note ?? null,
			fromVesselId: toVesselId ? b.vesselId : null,
			toVesselId
		});
	});
	return getBatch(user, batchId);
}

/** Options for the new-batch form: the user's usable vessels with when each is next free. */
export async function vesselChoices(user: PublicUser, from: IsoDay, durationDays: number) {
	const rows = await db()
		.select({
			id: vessels.id,
			name: vessels.name,
			kind: vessels.kind,
			capacityLiters: vessels.capacityLiters
		})
		.from(vessels)
		.where(and(eq(vessels.userId, user.id), sql`${vessels.archivedAt} IS NULL`))
		.orderBy(asc(sql`lower(${vessels.name})`));
	const all = await bookings(db(), { userId: user.id });
	return rows.map((v) => ({ ...v, freeFrom: nextFreeStart(v.id, all, from, durationDays) }));
}
