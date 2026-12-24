<script lang="ts">
	import { enhanced } from '#lib/enhance.ts';
	import { fmtDay, fmtLiters } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const b = $derived(data.batch);
	const errors: Record<string, string> = $derived(form?.errors ?? {});
	const values = $derived((form?.values ?? null) as Record<string, string> | null);
	const suggested = $derived(
		(form as { details?: { suggestedStart?: string } } | null)?.details?.suggestedStart ?? null
	);
	const planned = $derived(b.status === 'planned');
	const v = (name: string, fallback: unknown) =>
		values?.[name] ?? (fallback == null ? '' : String(fallback));
	let confirmDelete = $state(false);
	// svelte-ignore state_referenced_locally
	let plannedStart = $state(data.batch.plannedStart);

	const numberFields = $derived([
		{ name: 'og', label: 'Original gravity', step: '0.001', value: b.og },
		{ name: 'targetFg', label: 'Target FG', step: '0.001', value: b.targetFg },
		{ name: 'targetPh', label: 'Target pH', step: '0.01', value: b.targetPh },
		{ name: 'tempMinC', label: 'Lowest °C', step: '0.1', value: b.tempMinC },
		{ name: 'tempMaxC', label: 'Highest °C', step: '0.1', value: b.tempMaxC }
	]);
</script>

<svelte:head><title>Edit {b.name} · Fermentry</title></svelte:head>

<a class="link text-sm" href="/batches/{b.id}">← {b.name}</a>
<h1 class="mt-2 text-3xl font-bold">Edit batch</h1>

<form
	method="POST"
	action="?/save"
	class="panel mt-6 space-y-5 p-6"
	novalidate
	{@attach enhanced()}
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
					Use {fmtDay(suggested)} instead
				</button>
			{/if}
		</div>
	{/if}
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Name</label>
			<input
				class="input"
				id="name"
				name="name"
				value={v('name', b.name)}
				aria-invalid={errors.name ? 'true' : undefined}
			/>
			{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
		</div>
		<div>
			<label class="label" for="volumeLiters">Volume (litres)</label>
			<input
				class="input num"
				id="volumeLiters"
				name="volumeLiters"
				type="number"
				step="0.1"
				value={v('volumeLiters', b.volumeLiters)}
				aria-invalid={errors.volumeLiters ? 'true' : undefined}
			/>
			{#if errors.volumeLiters}<p class="field-error">{errors.volumeLiters}</p>{/if}
		</div>
		{#if planned}
			<div>
				<label class="label" for="vesselId">Vessel</label>
				<select
					class="input"
					id="vesselId"
					name="vesselId"
					value={v('vesselId', b.vessel.id)}
					aria-invalid={errors.vesselId ? 'true' : undefined}
				>
					{#each data.vessels as vessel (vessel.id)}
						<option value={vessel.id}>{vessel.name} · {fmtLiters(vessel.capacityLiters)}</option>
					{/each}
				</select>
				{#if errors.vesselId}<p class="field-error">{errors.vesselId}</p>{/if}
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
				<p class="hint">
					The booking keeps its length of {Math.round(
						(Date.parse(b.booking.until) - Date.parse(b.booking.from)) / 86_400_000
					)} days.
				</p>
				{#if errors.plannedStart}<p class="field-error">{errors.plannedStart}</p>{/if}
			</div>
		{:else}
			<p class="self-end text-sm text-muted">
				Vessel and start date are fixed once a batch has started. Rack it from the batch page to
				move it.
			</p>
		{/if}
	</div>
	<div class="grid gap-4 sm:grid-cols-3">
		{#each numberFields as f (f.name)}
			<div>
				<label class="label" for={f.name}>{f.label}</label>
				<input
					class="input num"
					id={f.name}
					name={f.name}
					type="number"
					step={f.step}
					inputmode="decimal"
					value={v(f.name, f.value)}
					aria-invalid={errors[f.name] ? 'true' : undefined}
				/>
				{#if errors[f.name]}<p class="field-error">{errors[f.name]}</p>{/if}
			</div>
		{/each}
	</div>
	<div>
		<label class="label" for="notes">Notes</label>
		<textarea class="input" id="notes" name="notes" rows="4">{v('notes', b.notes)}</textarea>
	</div>
	<div class="flex gap-2">
		<button class="btn btn-primary" type="submit">Save changes</button>
		<a class="btn btn-ghost" href="/batches/{b.id}">Cancel</a>
	</div>
</form>

<section class="panel mt-6 space-y-3 border-danger/30 p-6">
	<h2 class="text-lg font-bold text-danger">Delete this batch</h2>
	<p class="text-sm text-muted">
		Removes the batch with its readings, schedule and timeline. To keep the history of a failed
		batch, dump it instead.
	</p>
	{#if !confirmDelete}
		<button class="btn btn-danger" type="button" onclick={() => (confirmDelete = true)}>
			Delete batch…
		</button>
	{:else}
		<form method="POST" action="?/delete" class="flex gap-2" {@attach enhanced()}>
			<button class="btn btn-danger" type="submit">Yes, delete “{b.name}”</button>
			<button class="btn btn-ghost" type="button" onclick={() => (confirmDelete = false)}>
				Cancel
			</button>
		</form>
	{/if}
</section>
