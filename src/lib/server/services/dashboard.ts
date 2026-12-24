/** The Today screen: what needs doing, what is fermenting, and what is blocked. */
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { addDays, diffDays, todayIn, type IsoDay } from '#lib/domain/dates.ts';
import type { BatchKind } from '#lib/domain/kinds.ts';
import type { BatchProgress } from '#lib/domain/readings.ts';
import { agenda, type Bucket } from '#lib/domain/schedule.ts';
import { VESSEL_HOLDING, type BatchStatus } from '#lib/domain/status.ts';
import { db } from '#lib/server/db/index.ts';
import { batchTasks, batches, readings, vessels } from '#lib/server/db/schema.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';
import { batchProgress } from '#lib/server/services/batches.ts';

export interface AgendaEntry {
	taskId: string;
	title: string;
	notes: string | null;
	dueOn: IsoDay;
	dayOffset: number;
	daysLate: number;
	bucket: Exclude<Bucket, 'later'>;
	batch: { id: string; name: string; kind: BatchKind };
}

export interface ActiveCard {
	id: string;
	name: string;
	kind: BatchKind;
	status: BatchStatus;
	vesselName: string;
	day: number;
	expectedEnd: IsoDay;
	daysLeft: number;
	progress: BatchProgress;
	lastReadingAt: string | null;
}

export interface UpcomingStart {
	id: string;
	name: string;
	kind: BatchKind;
	vesselName: string;
	plannedStart: IsoDay;
	daysAway: number;
	/** Another batch is still in the vessel past its expected end. */
	blockedBy: string | null;
}

export interface Overrun {
	id: string;
	name: string;
	vesselName: string;
	expectedEnd: IsoDay;
	daysOver: number;
}

export interface Today {
	today: IsoDay;
	agenda: { overdue: AgendaEntry[]; today: AgendaEntry[]; upcoming: AgendaEntry[] };
	active: ActiveCard[];
	starts: UpcomingStart[];
	overruns: Overrun[];
	vessels: { total: number; inUse: number; free: number };
	packagedCount: number;
}

export async function today(user: PublicUser): Promise<Today> {
	const day = todayIn(user.timeZone);
	const rows = await db()
		.select({ batch: batches, vesselName: vessels.name })
		.from(batches)
		.innerJoin(vessels, eq(vessels.id, batches.vesselId))
		.where(
			and(
				eq(batches.userId, user.id),
				inArray(batches.status, ['planned', 'fermenting', 'conditioning', 'packaged'])
			)
		)
		.orderBy(asc(batches.occupiedFrom));
	const working = rows.filter((r) => r.batch.status !== 'planned');
	const ids = working.map((r) => r.batch.id);

	const [taskRows, readingRows, vesselRows] = await Promise.all([
		ids.length
			? db().select().from(batchTasks).where(inArray(batchTasks.batchId, ids))
			: Promise.resolve([]),
		ids.length
			? db()
					.select()
					.from(readings)
					.where(inArray(readings.batchId, ids))
					.orderBy(asc(readings.takenAt))
			: Promise.resolve([]),
		db()
			.select({ id: vessels.id })
			.from(vessels)
			.where(and(eq(vessels.userId, user.id), isNull(vessels.archivedAt)))
	]);

	const entries: AgendaEntry[] = [];
	for (const { batch } of working) {
		const items = agenda(
			batch,
			taskRows.filter((t) => t.batchId === batch.id),
			day
		);
		for (const item of items) {
			if (item.bucket === 'later') continue;
			entries.push({
				taskId: item.task.id,
				title: item.task.title,
				notes: item.task.notes,
				dueOn: item.due,
				dayOffset: item.task.dayOffset,
				daysLate: item.daysLate,
				bucket: item.bucket,
				batch: { id: batch.id, name: batch.name, kind: batch.kind }
			});
		}
	}
	entries.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));

	const inProgress = working.filter(
		(r) => r.batch.status === 'fermenting' || r.batch.status === 'conditioning'
	);
	const active: ActiveCard[] = inProgress.map(({ batch, vesselName }) => {
		const mine = readingRows.filter((r) => r.batchId === batch.id);
		return {
			id: batch.id,
			name: batch.name,
			kind: batch.kind,
			status: batch.status,
			vesselName,
			day: diffDays(batch.startedOn!, day),
			expectedEnd: batch.occupiedUntil,
			daysLeft: diffDays(day, batch.occupiedUntil),
			progress: batchProgress(batch, mine),
			lastReadingAt: mine[mine.length - 1]?.takenAt.toISOString() ?? null
		};
	});

	const overruns: Overrun[] = inProgress
		.filter(({ batch }) => batch.occupiedUntil <= day)
		.map(({ batch, vesselName }) => ({
			id: batch.id,
			name: batch.name,
			vesselName,
			expectedEnd: batch.occupiedUntil,
			daysOver: diffDays(batch.occupiedUntil, day)
		}));

	const horizon = addDays(day, 7);
	const starts: UpcomingStart[] = rows
		.filter((r) => r.batch.status === 'planned' && r.batch.plannedStart <= horizon)
		.map(({ batch, vesselName }) => {
			const blocker = inProgress.find(
				(r) =>
					r.batch.vesselId === batch.vesselId &&
					r.batch.occupiedUntil <= day &&
					batch.plannedStart <= day
			);
			return {
				id: batch.id,
				name: batch.name,
				kind: batch.kind,
				vesselName,
				plannedStart: batch.plannedStart,
				daysAway: diffDays(day, batch.plannedStart),
				blockedBy: blocker?.batch.name ?? null
			};
		});

	const holdingToday = new Set(
		rows
			.filter(
				(r) =>
					VESSEL_HOLDING.includes(r.batch.status) &&
					r.batch.occupiedFrom <= day &&
					(r.batch.occupiedUntil > day || r.batch.status !== 'planned')
			)
			.map((r) => r.batch.vesselId)
	);
	const total = vesselRows.length;
	const inUse = vesselRows.filter((v) => holdingToday.has(v.id)).length;

	return {
		today: day,
		agenda: {
			overdue: entries.filter((e) => e.bucket === 'overdue'),
			today: entries.filter((e) => e.bucket === 'today'),
			upcoming: entries.filter((e) => e.bucket === 'upcoming')
		},
		active,
		starts,
		overruns,
		vessels: { total, inUse, free: total - inUse },
		packagedCount: working.filter((r) => r.batch.status === 'packaged').length
	};
}
