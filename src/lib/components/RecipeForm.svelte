<script lang="ts">
	/** Recipe fields plus the step schedule; used by the new and edit screens. */
	import StepsEditor from '#lib/components/StepsEditor.svelte';
	import { BATCH_KINDS, KINDS } from '#lib/domain/kinds.ts';
	import { enhancedWithPending } from '#lib/enhance.ts';

	interface Initial {
		name?: string;
		kind?: string;
		style?: string | null;
		durationDays?: number | string;
		targetOg?: number | string | null;
		targetFg?: number | string | null;
		targetPh?: number | string | null;
		tempMinC?: number | string | null;
		tempMaxC?: number | string | null;
		notes?: string | null;
		steps?: { dayOffset: number | string; title: string; notes?: string | null }[];
	}

	let {
		initial = {},
		errors = {},
		message = null,
		submitLabel = 'Save recipe',
		action = undefined
	}: {
		initial?: Initial;
		errors?: Record<string, string>;
		message?: string | null;
		submitLabel?: string;
		action?: string;
	} = $props();

	let busy = $state(false);
	const val = (v: unknown) => (v == null ? '' : String(v));
	const targetFields = [
		{ name: 'targetOg', label: 'Target OG', step: '0.001', placeholder: '1.060' },
		{ name: 'targetFg', label: 'Target FG', step: '0.001', placeholder: '1.010' },
		{ name: 'targetPh', label: 'Target pH', step: '0.01', placeholder: '3.6' },
		{ name: 'tempMinC', label: 'Lowest °C', step: '0.1', placeholder: '18' },
		{ name: 'tempMaxC', label: 'Highest °C', step: '0.1', placeholder: '21' }
	] as const;
</script>

<form
	method="POST"
	{action}
	class="panel space-y-5 p-6"
	novalidate
	{@attach enhancedWithPending((p) => (busy = p))}
>
	{#if message}
		<p class="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">{message}</p>
	{/if}
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label class="label" for="name">Name</label>
			<input
				class="input"
				id="name"
				name="name"
				value={val(initial.name)}
				aria-invalid={errors.name ? 'true' : undefined}
			/>
			{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
		</div>
		<div>
			<label class="label" for="kind">Ferments</label>
			<select
				class="input"
				id="kind"
				name="kind"
				value={val(initial.kind) || 'beer'}
				aria-invalid={errors.kind ? 'true' : undefined}
			>
				{#each BATCH_KINDS as k (k)}<option value={k}>{KINDS[k].label}</option>{/each}
			</select>
			{#if errors.kind}<p class="field-error">{errors.kind}</p>{/if}
		</div>
		<div>
			<label class="label" for="style">Style</label>
			<input
				class="input"
				id="style"
				name="style"
				value={val(initial.style)}
				placeholder="Optional"
			/>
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
				value={val(initial.durationDays) || '14'}
				aria-invalid={errors.durationDays ? 'true' : undefined}
			/>
			<p class="hint">How long a batch usually books its vessel.</p>
			{#if errors.durationDays}<p class="field-error">{errors.durationDays}</p>{/if}
		</div>
	</div>
	<div class="grid gap-4 sm:grid-cols-5">
		{#each targetFields as f (f.name)}
			<div>
				<label class="label" for={f.name}>{f.label}</label>
				<input
					class="input num"
					id={f.name}
					name={f.name}
					type="number"
					step={f.step}
					inputmode="decimal"
					placeholder={f.placeholder}
					value={val(initial[f.name])}
					aria-invalid={errors[f.name] ? 'true' : undefined}
				/>
				{#if errors[f.name]}<p class="field-error">{errors[f.name]}</p>{/if}
			</div>
		{/each}
	</div>
	<StepsEditor initial={initial.steps ?? []} {errors} />
	<div>
		<label class="label" for="notes">Notes</label>
		<textarea
			class="input"
			id="notes"
			name="notes"
			rows="4"
			placeholder="Ingredients, process, lessons">{val(initial.notes)}</textarea
		>
	</div>
	<button class="btn btn-primary" type="submit" disabled={busy}>
		{busy ? 'Saving…' : submitLabel}
	</button>
</form>
