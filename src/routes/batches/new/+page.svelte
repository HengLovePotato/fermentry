<script lang="ts">
	import { BATCH_KINDS, KINDS } from '#lib/domain/kinds.ts';
	import { enhancedWithPending } from '#lib/enhance.ts';
	import { fmtDay, fmtGravity, fmtLiters } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const errors: Record<string, string> = $derived(form?.errors ?? {});
	const suggested = $derived(
		(form as { details?: { suggestedStart?: string } } | null)?.details?.suggestedStart ?? null
	);

	// Form state starts from the query-string prefill and keeps the user's edits across failures.
	// svelte-ignore state_referenced_locally
	let recipeId = $state(data.prefill.recipeId);
	// svelte-ignore state_referenced_locally
	let plannedStart = $state(data.prefill.plannedStart);
	// svelte-ignore state_referenced_locally
	let vesselId = $state(data.prefill.vesselId);
	let busy = $state(false);
	/** Every other field, bound so that re-rendering (e.g. after picking a recipe) keeps input. */
	let fields = $state<Record<string, string>>({
		name: '',
		kind: '',
		volumeLiters: '',
		durationDays: '',
		og: '',
		targetFg: '',
		targetPh: '',
		tempMinC: '',
		tempMaxC: '',
		notes: ''
	});
	$effect(() => {
		if (form?.values) {
			const v = form.values as Record<string, string>;
			recipeId = v.recipeId ?? '';
			plannedStart = v.plannedStart ?? plannedStart;
			vesselId = v.vesselId ?? '';
			for (const key of Object.keys(fields)) fields[key] = v[key] ?? '';
		}
	});

	const recipe = $derived(data.recipes.find((r) => r.id === recipeId));
	const year = $derived(data.today.slice(0, 4));
</script>

<svelte:head><title>Plan a batch · Fermentry</title></svelte:head>

<a class="link text-sm" href="/batches">← Batches</a>
<h1 class="mt-2 text-3xl font-bold">Plan a batch</h1>
<p class="mt-1 text-muted">
	Book a vessel for the days the batch needs. You start it for real on brew day.
</p>

{#if data.vessels.length === 0}
	<div class="panel mt-6 p-6">
		<p>You need a vessel first: a bucket, carboy, crock or jar.</p>
		<a class="btn btn-primary mt-3" href="/vessels">Add a vessel</a>
	</div>
{:else}
	<form
		method="POST"
		class="panel mt-6 space-y-5 p-6"
		novalidate
		{@attach enhancedWithPending((p) => (busy = p))}
	>
		{#if form?.message}
			<div class="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">
				<p>{form.message}</p>
				{#if suggested}
					<button
						type="button"
						class="btn btn-secondary btn-sm mt-2"
						onclick={() => (plannedStart = suggested)}
					>
						Use {fmtDay(suggested, year)} instead
					</button>
				{/if}
			</div>
		{/if}

		<div class="grid gap-4 sm:grid-cols-2">
			<div class="sm:col-span-2">
				<label class="label" for="name">Batch name</label>
				<input
					class="input"
					id="name"
					name="name"
					required
					placeholder="IPA #5"
					bind:value={fields.name}
					aria-invalid={errors.name ? 'true' : undefined}
				/>
				{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
			</div>
			<div>
				<label class="label" for="recipeId">Recipe</label>
				<select class="input" id="recipeId" name="recipeId" bind:value={recipeId}>
					<option value="">No recipe</option>
					{#each data.recipes as r (r.id)}
						<option value={r.id}>{r.name}</option>
					{/each}
				</select>
				<p class="hint">
					{#if recipe}
						Copies {recipe.stepCount} steps and its targets; books {recipe.durationDays} days.
					{:else}
						<a class="link" href="/recipes/new">Create a recipe</a> to reuse step schedules.
					{/if}
				</p>
				{#if errors.recipeId}<p class="field-error">{errors.recipeId}</p>{/if}
			</div>
			<div>
				<label class="label" for="kind">What’s fermenting</label>
				<select class="input" id="kind" name="kind" aria-invalid={errors.kind ? 'true' : undefined}>
					<option value="">
						{recipe ? `From recipe (${KINDS[recipe.kind].label})` : 'Choose…'}
					</option>
					{#each BATCH_KINDS as k (k)}
						<option value={k}>{KINDS[k].label}</option>
					{/each}
				</select>
				{#if errors.kind}<p class="field-error">{errors.kind}</p>{/if}
			</div>
			<div>
				<label class="label" for="vesselId">Vessel</label>
				<select
					class="input"
					id="vesselId"
					name="vesselId"
					bind:value={vesselId}
					aria-invalid={errors.vesselId ? 'true' : undefined}
				>
					<option value="">Choose…</option>
					{#each data.vessels as v (v.id)}
						<option value={v.id}>
							{v.name} · {fmtLiters(v.capacityLiters)} · {v.freeFrom <= data.today
								? 'free now'
								: `free from ${fmtDay(v.freeFrom, year)}`}
						</option>
					{/each}
				</select>
				{#if errors.vesselId}<p class="field-error">{errors.vesselId}</p>{/if}
			</div>
			<div>
				<label class="label" for="volumeLiters">Volume (litres)</label>
				<input
					class="input num"
					id="volumeLiters"
					name="volumeLiters"
					type="number"
					step="0.1"
					min="0.1"
					inputmode="decimal"
					bind:value={fields.volumeLiters}
					aria-invalid={errors.volumeLiters ? 'true' : undefined}
				/>
				{#if errors.volumeLiters}<p class="field-error">{errors.volumeLiters}</p>{/if}
			</div>
			<div>
				<label class="label" for="plannedStart">Start date</label>
				<input
					class="input"
					id="plannedStart"
					name="plannedStart"
					type="date"
					bind:value={plannedStart}
					aria-invalid={errors.plannedStart ? 'true' : undefined}
				/>
				{#if errors.plannedStart}<p class="field-error">{errors.plannedStart}</p>{/if}
			</div>
			<div>
				<label class="label" for="durationDays">Days in the vessel</label>
				<input
					class="input num"
					id="durationDays"
					name="durationDays"
					type="number"
					min="1"
					max="730"
					placeholder={String(recipe?.durationDays ?? 14)}
					bind:value={fields.durationDays}
					aria-invalid={errors.durationDays ? 'true' : undefined}
				/>
				<p class="hint">
					Leave empty for {recipe ? 'the recipe’s' : 'the default'}
					{recipe?.durationDays ?? 14} days.
				</p>
				{#if errors.durationDays}<p class="field-error">{errors.durationDays}</p>{/if}
			</div>
		</div>

		<details
			class="rounded-xl border border-line p-4"
			open={Object.keys(errors).some((k) =>
				['og', 'targetFg', 'targetPh', 'tempMinC', 'tempMaxC'].includes(k)
			)}
		>
			<summary class="cursor-pointer text-sm font-semibold">
				Targets and measurements (optional)
			</summary>
			<div class="mt-4 grid gap-4 sm:grid-cols-3">
				{#each [{ name: 'og', label: 'Original gravity', step: '0.001', ph: recipe?.targetOg ? `target ${fmtGravity(recipe.targetOg)}` : '1.050' }, { name: 'targetFg', label: 'Target FG', step: '0.001', ph: recipe?.targetFg ? `${fmtGravity(recipe.targetFg)} (recipe)` : '1.010' }, { name: 'targetPh', label: 'Target pH', step: '0.01', ph: recipe?.targetPh ? `${recipe.targetPh} (recipe)` : '3.6' }, { name: 'tempMinC', label: 'Lowest °C', step: '0.1', ph: recipe?.tempMinC != null ? `${recipe.tempMinC} (recipe)` : '18' }, { name: 'tempMaxC', label: 'Highest °C', step: '0.1', ph: recipe?.tempMaxC != null ? `${recipe.tempMaxC} (recipe)` : '21' }] as f (f.name)}
					<div>
						<label class="label" for={f.name}>{f.label}</label>
						<input
							class="input num"
							id={f.name}
							name={f.name}
							type="number"
							step={f.step}
							inputmode="decimal"
							placeholder={f.ph}
							bind:value={fields[f.name]}
							aria-invalid={errors[f.name] ? 'true' : undefined}
						/>
						{#if errors[f.name]}<p class="field-error">{errors[f.name]}</p>{/if}
					</div>
				{/each}
			</div>
			<p class="hint mt-3">Empty targets are copied from the recipe, when there is one.</p>
		</details>

		<div>
			<label class="label" for="notes">Notes</label>
			<textarea class="input" id="notes" name="notes" rows="3" bind:value={fields.notes}></textarea>
		</div>
		<button class="btn btn-primary" type="submit" disabled={busy}>
			{busy ? 'Planning…' : 'Plan batch'}
		</button>
	</form>
{/if}
