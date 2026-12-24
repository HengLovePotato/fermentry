<script lang="ts">
	/** Repeating rows for a recipe's step schedule, posted as steps.<i>.dayOffset / title / notes. */
	interface Row {
		key: number;
		dayOffset: string;
		title: string;
		notes: string;
	}

	let {
		initial = [],
		errors = {}
	}: {
		initial?: { dayOffset: string | number; title: string; notes?: string | null }[];
		errors?: Record<string, string>;
	} = $props();

	let next = 0;
	const toRow = (r: { dayOffset: string | number; title: string; notes?: string | null }): Row => ({
		key: next++,
		dayOffset: String(r.dayOffset),
		title: r.title,
		notes: r.notes ?? ''
	});
	// The initial rows seed the editor once; edits are local state from then on.
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(initial.map(toRow));

	function add() {
		const last = rows[rows.length - 1];
		rows.push(toRow({ dayOffset: last ? Number(last.dayOffset || 0) + 1 : 0, title: '' }));
	}
	function remove(index: number) {
		rows.splice(index, 1);
	}
</script>

<fieldset>
	<legend class="label">Step schedule</legend>
	<p class="hint mb-3">
		Day 0 is the day the batch starts. Use negative days for prep, like a yeast starter on day −1.
	</p>
	{#if errors.steps}<p class="field-error mb-2" role="alert">{errors.steps}</p>{/if}
	<ol class="space-y-2">
		{#each rows as row, i (row.key)}
			<li class="grid grid-cols-[5rem_1fr_auto] items-start gap-2" data-testid="step-row">
				<div>
					<label class="sr-only" for="step-day-{row.key}">Day</label>
					<input
						id="step-day-{row.key}"
						class="input num"
						type="number"
						min="-14"
						max="365"
						name="steps.{i}.dayOffset"
						bind:value={row.dayOffset}
						aria-label="Day"
						aria-invalid={errors[`steps.${i}.dayOffset`] ? 'true' : undefined}
					/>
				</div>
				<div class="space-y-1">
					<input
						class="input"
						name="steps.{i}.title"
						bind:value={row.title}
						placeholder="What to do"
						aria-label="Step"
						aria-invalid={errors[`steps.${i}.title`] ? 'true' : undefined}
					/>
					<input
						class="input text-xs"
						name="steps.{i}.notes"
						bind:value={row.notes}
						placeholder="Notes (optional)"
						aria-label="Step notes"
					/>
					{#each ['dayOffset', 'title', 'notes'] as f (f)}
						{#if errors[`steps.${i}.${f}`]}
							<p class="field-error">{errors[`steps.${i}.${f}`]}</p>
						{/if}
					{/each}
				</div>
				<button
					type="button"
					class="btn btn-ghost btn-sm mt-1"
					onclick={() => remove(i)}
					aria-label="Remove step {i + 1}"
				>
					✕
				</button>
			</li>
		{/each}
	</ol>
	<button type="button" class="btn btn-secondary btn-sm mt-3" onclick={add}>+ Add step</button>
</fieldset>
