/**
 * Step schedules. Every task is a day offset from the batch's start (day 0 = brew day), so the due
 * dates follow the batch when it starts earlier or later than planned.
 */
import { addDays, diffDays, type IsoDay } from './dates.ts';

export const MAX_DAY_OFFSET = 365;

export interface TaskLike {
	id: string;
	dayOffset: number;
	doneAt: Date | string | null;
}

export interface BatchAnchor {
	plannedStart: IsoDay;
	startedOn: IsoDay | null;
}

/** The day the schedule counts from: the real start once there is one. */
export const anchorDay = (b: BatchAnchor): IsoDay => b.startedOn ?? b.plannedStart;

export const dueOn = (b: BatchAnchor, dayOffset: number): IsoDay =>
	addDays(anchorDay(b), dayOffset);

/** Day number of a started batch (0 on the day it started), or null before it starts. */
export function dayNumber(startedOn: IsoDay | null, today: IsoDay): number | null {
	return startedOn ? diffDays(startedOn, today) : null;
}

/** Turns a chosen date back into an offset (for adding a task by date). */
export const offsetFor = (b: BatchAnchor, day: IsoDay): number => diffDays(anchorDay(b), day);

export type Bucket = 'overdue' | 'today' | 'upcoming' | 'later';

export function bucketFor(due: IsoDay, today: IsoDay, upcomingDays = 7): Bucket {
	const d = diffDays(today, due);
	if (d < 0) return 'overdue';
	if (d === 0) return 'today';
	if (d <= upcomingDays) return 'upcoming';
	return 'later';
}

export interface AgendaItem<T> {
	task: T;
	due: IsoDay;
	bucket: Bucket;
	daysLate: number;
}

/** Open tasks of one batch with their due dates, earliest first. */
export function agenda<T extends TaskLike>(
	batch: BatchAnchor,
	tasks: readonly T[],
	today: IsoDay,
	upcomingDays = 7
): AgendaItem<T>[] {
	return tasks
		.filter((t) => !t.doneAt)
		.map((task) => {
			const due = dueOn(batch, task.dayOffset);
			return {
				task,
				due,
				bucket: bucketFor(due, today, upcomingDays),
				daysLate: Math.max(0, diffDays(due, today))
			};
		})
		.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.task.dayOffset - b.task.dayOffset));
}
