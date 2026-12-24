<script lang="ts">
	/** Logs a reading; fields are ordered by what the kind of ferment tracks. */
	import { enhancedWithPending } from '#lib/enhance.ts';

	let {
		tracksGravity,
		tracksPh,
		defaultTakenAt,
		errors = {},
		values = {},
		message = null
	}: {
		tracksGravity: boolean;
		tracksPh: boolean;
		defaultTakenAt: string;
		errors?: Record<string, string>;
		values?: Record<string, string>;
		message?: string | null;
	} = $props();

	let busy = $state(false);
	const fields = $derived(
		[
			{
				name: 'gravity',
				label: 'Gravity (SG)',
				step: '0.001',
				placeholder: '1.050',
				show: tracksGravity
			},
			{ name: 'ph', label: 'pH', step: '0.01', placeholder: '3.80', show: tracksPh },
			{
				name: 'temperatureC',
				label: 'Temperature (°C)',
				step: '0.1',
				placeholder: '19',
				show: true
			}
		].sort((a, b) => Number(b.show) - Number(a.show))
	);
</script>

<form
	method="POST"
	action="?/reading"
	class="space-y-3"
	novalidate
	{@attach enhancedWithPending((p) => (busy = p))}
	data-testid="reading-form"
>
	{#if message}
		<p class="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">{message}</p>
	{/if}
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
		<div class="col-span-2 sm:col-span-1">
			<label class="label" for="takenAt">Taken at</label>
			<input
				class="input"
				id="takenAt"
				name="takenAt"
				type="datetime-local"
				value={values.takenAt ?? defaultTakenAt}
				max={defaultTakenAt}
				aria-invalid={errors.takenAt ? 'true' : undefined}
			/>
			{#if errors.takenAt}<p class="field-error">{errors.takenAt}</p>{/if}
		</div>
		{#each fields as f (f.name)}
			<div>
				<label class="label" for={f.name}>{f.label}</label>
				<input
					class="input num"
					id={f.name}
					name={f.name}
					type="number"
					inputmode="decimal"
					step={f.step}
					placeholder={f.placeholder}
					value={values[f.name] ?? ''}
					aria-invalid={errors[f.name] ? 'true' : undefined}
				/>
				{#if errors[f.name]}<p class="field-error">{errors[f.name]}</p>{/if}
			</div>
		{/each}
	</div>
	<div>
		<label class="label" for="reading-note">Note</label>
		<input
			class="input"
			id="reading-note"
			name="note"
			value={values.note ?? ''}
			placeholder="Smell, taste, airlock…"
		/>
	</div>
	<button class="btn btn-primary" type="submit" disabled={busy}>
		{busy ? 'Saving…' : 'Log reading'}
	</button>
</form>
