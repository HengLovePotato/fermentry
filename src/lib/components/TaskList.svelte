<script lang="ts">
	/** A batch's step schedule with tick boxes. Posts to `?/toggleTask` and `?/deleteTask`. */
	import { enhanced } from '#lib/enhance.ts';
	import { diffDays } from '#lib/domain/dates.ts';
	import { fmtDay, relativeDay } from '#lib/format.ts';

	interface Task {
		id: string;
		dayOffset: number;
		dueOn: string;
		title: string;
		notes: string | null;
		done: boolean;
	}

	let {
		tasks,
		today,
		started,
		editable = true
	}: { tasks: Task[]; today: string; started: boolean; editable?: boolean } = $props();
	const year = $derived(today.slice(0, 4));
	const isLate = (t: Task) => started && !t.done && t.dueOn < today;
	const isDue = (t: Task) => started && !t.done && t.dueOn === today;
</script>

{#if tasks.length === 0}
	<p class="text-sm text-muted">No steps yet. Add one below, or plan batches from a recipe.</p>
{:else}
	<ul class="divide-y divide-line">
		{#each tasks as task (task.id)}
			<li class="flex items-start gap-3 py-2.5" data-testid="task" data-done={task.done}>
				<form method="POST" action="?/toggleTask" {@attach enhanced()}>
					<input type="hidden" name="id" value={task.id} />
					<input type="hidden" name="done" value={task.done ? 'false' : 'true'} />
					<button
						type="submit"
						disabled={!editable}
						class="mt-0.5 flex size-5 items-center justify-center rounded border-2 {task.done
							? 'border-ok bg-ok text-white'
							: 'border-line bg-card hover:border-brand'}"
						aria-label="{task.done ? 'Reopen' : 'Done'}: {task.title}"
						aria-pressed={task.done}
					>
						{#if task.done}<svg
								viewBox="0 0 16 16"
								class="size-3.5"
								fill="none"
								stroke="currentColor"
								stroke-width="2.5"
								aria-hidden="true"
							>
								<path d="m3.5 8.5 3 3 6-7" />
							</svg>{/if}
					</button>
				</form>
				<div class="min-w-0 flex-1">
					<p class="text-sm font-medium {task.done ? 'text-muted line-through' : ''}">
						{task.title}
					</p>
					{#if task.notes}<p class="text-xs text-muted">{task.notes}</p>{/if}
				</div>
				<div class="shrink-0 text-right text-xs">
					<span class="num block text-muted">Day {task.dayOffset}</span>
					<span
						class="block {isLate(task)
							? 'font-semibold text-danger'
							: isDue(task)
								? 'font-semibold text-amber'
								: 'text-muted'}"
						title={fmtDay(task.dueOn, year)}
					>
						{started ? relativeDay(task.dueOn, today) : fmtDay(task.dueOn, year)}
						{#if isLate(task)}<span class="sr-only">
								(overdue by {diffDays(task.dueOn, today)} days)
							</span>{/if}
					</span>
				</div>
				{#if editable}
					<form method="POST" action="?/deleteTask" {@attach enhanced()}>
						<input type="hidden" name="id" value={task.id} />
						<button
							type="submit"
							class="btn btn-ghost btn-sm px-2"
							aria-label="Delete step: {task.title}"
						>
							✕
						</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
