import { and, eq, sql } from 'drizzle-orm';
import { offsetFor } from '#lib/domain/schedule.ts';
import { db } from '#lib/server/db/index.ts';
import { batchTasks, batches, type Batch } from '#lib/server/db/schema.ts';
import { invalid, notFound, parse } from '#lib/server/errors.ts';
import { MAX_OFFSET, MIN_OFFSET, taskPatchSchema, taskSchema } from '#lib/server/validation.ts';
import type { PublicUser } from '#lib/server/services/auth.ts';
import { toTask, type TaskView } from '#lib/server/services/batches.ts';
import { ownedBatch } from '#lib/server/services/common.ts';

function resolveOffset(batch: Batch, dayOffset: number | undefined, due: string | undefined) {
	if (dayOffset !== undefined) return dayOffset;
	if (due === undefined) return undefined;
	const offset = offsetFor(batch, due);
	if (offset < MIN_OFFSET || offset > MAX_OFFSET) {
		throw invalid('That date is too far from the batch start.', {
			dueOn: `Pick a date between ${MIN_OFFSET} and ${MAX_OFFSET} days from the start.`
		});
	}
	return offset;
}

export async function addTask(
	user: PublicUser,
	batchId: string,
	input: unknown
): Promise<TaskView> {
	const data = parse(taskSchema, input);
	const batch = await ownedBatch(db(), user.id, batchId);
	const dayOffset = resolveOffset(batch, data.dayOffset, data.dueOn)!;
	const [{ next } = { next: 0 }] = await db()
		.select({ next: sql<number>`coalesce(max(${batchTasks.position}) + 1, 0)::int` })
		.from(batchTasks)
		.where(eq(batchTasks.batchId, batch.id));
	const [row] = await db()
		.insert(batchTasks)
		.values({
			batchId: batch.id,
			dayOffset,
			title: data.title,
			notes: data.notes ?? null,
			position: next
		})
		.returning();
	return toTask(batch, row!);
}

async function ownedTask(userId: string, taskId: string) {
	const [row] = await db()
		.select({ task: batchTasks, batch: batches })
		.from(batchTasks)
		.innerJoin(batches, eq(batches.id, batchTasks.batchId))
		.where(and(eq(batchTasks.id, taskId), eq(batches.userId, userId)))
		.limit(1);
	if (!row) throw notFound('Task');
	return row;
}

/** Edits a task or ticks it off (`done: true`) / reopens it (`done: false`). */
export async function updateTask(
	user: PublicUser,
	taskId: string,
	input: unknown
): Promise<TaskView> {
	const data = parse(taskPatchSchema, input);
	const { task, batch } = await ownedTask(user.id, taskId);
	const dayOffset = resolveOffset(batch, data.dayOffset, data.dueOn);
	const [row] = await db()
		.update(batchTasks)
		.set({
			...(data.title !== undefined ? { title: data.title } : {}),
			...(data.notes !== undefined ? { notes: data.notes } : {}),
			...(dayOffset !== undefined ? { dayOffset } : {}),
			...(data.done !== undefined ? { doneAt: data.done ? (task.doneAt ?? new Date()) : null } : {})
		})
		.where(eq(batchTasks.id, task.id))
		.returning();
	return toTask(batch, row!);
}

export async function deleteTask(user: PublicUser, taskId: string): Promise<void> {
	const { task } = await ownedTask(user.id, taskId);
	await db().delete(batchTasks).where(eq(batchTasks.id, task.id));
}
