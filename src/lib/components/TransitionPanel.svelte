<script lang="ts">
	/**
	 * The next steps a batch can take. Each button opens a small form (date, and a note or a vessel
	 * where the step needs one) that posts to the page's `?/transition` action.
	 */
	import { enhanced } from '#lib/enhance.ts';
	import { ACTION_LABELS, type BatchStatus } from '#lib/domain/status.ts';
	import { fmtLiters } from '#lib/format.ts';

	interface VesselOption {
		id: string;
		name: string;
		capacityLiters: number;
		freeFrom: string;
	}

	let {
		allowed,
		today,
		currentVesselId,
		vessels = [],
		errors = {},
		message = null,
		failedTo = null
	}: {
		allowed: BatchStatus[];
		today: string;
		currentVesselId: string;
		vessels?: VesselOption[];
		errors?: Record<string, string>;
		message?: string | null;
		/** The step whose form failed, so it reopens with the error. */
		failedTo?: BatchStatus | null;
	} = $props();

	// svelte-ignore state_referenced_locally
	let open = $state<BatchStatus | null>(failedTo);
	const others = $derived(vessels.filter((v) => v.id !== currentVesselId));

	const hints: Partial<Record<BatchStatus, string>> = {
		fermenting: 'Starts the schedule: task dates count from this day.',
		conditioning: 'Optionally rack into another vessel; the first one is free again.',
		packaged: 'Bottled or kegged. The vessel is free from this day.',
		completed: 'All gone. The batch moves to your history.',
		dumped: 'It didn’t work out. Say why, so the history helps next time.'
	};
</script>

{#if allowed.length === 0}
	<p class="text-sm text-muted">This batch is finished.</p>
{:else}
	<div class="flex flex-wrap gap-2">
		{#each allowed as to (to)}
			<button
				type="button"
				class="btn btn-sm {to === 'dumped'
					? 'btn-danger'
					: open === to
						? 'btn-primary'
						: 'btn-secondary'}"
				aria-expanded={open === to}
				onclick={() => (open = open === to ? null : to)}
			>
				{ACTION_LABELS[to]}
			</button>
		{/each}
	</div>

	{#if open}
		<form
			method="POST"
			action="?/transition"
			class="mt-3 space-y-3 rounded-xl border border-line bg-paper p-4"
			novalidate
			{@attach enhanced()}
			data-testid="transition-form"
		>
			<input type="hidden" name="to" value={open} />
			<p class="text-sm text-muted">{hints[open]}</p>
			{#if message && failedTo === open}
				<p class="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">{message}</p>
			{/if}
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="transition-on">Date</label>
					<input
						class="input"
						id="transition-on"
						name="on"
						type="date"
						max={today}
						value={today}
						aria-invalid={errors.on ? 'true' : undefined}
					/>
					{#if errors.on}<p class="field-error">{errors.on}</p>{/if}
				</div>
				{#if open === 'conditioning'}
					<div>
						<label class="label" for="transition-vessel">Rack into</label>
						<select
							class="input"
							id="transition-vessel"
							name="vesselId"
							aria-invalid={errors.vesselId ? 'true' : undefined}
						>
							<option value="">Stay in this vessel</option>
							{#each others as v (v.id)}
								<option value={v.id}>
									{v.name} ({fmtLiters(v.capacityLiters)}){v.freeFrom > today
										? ` · busy until ${v.freeFrom}`
										: ''}
								</option>
							{/each}
						</select>
						{#if errors.vesselId}<p class="field-error">{errors.vesselId}</p>{/if}
					</div>
				{/if}
			</div>
			<div>
				<label class="label" for="transition-note">
					{open === 'dumped' ? 'What went wrong?' : 'Note (optional)'}
				</label>
				<textarea
					class="input"
					id="transition-note"
					name="note"
					rows="2"
					required={open === 'dumped'}
					aria-invalid={errors.note ? 'true' : undefined}></textarea>
				{#if errors.note}<p class="field-error">{errors.note}</p>{/if}
			</div>
			<div class="flex gap-2">
				<button class="btn {open === 'dumped' ? 'btn-danger' : 'btn-primary'}" type="submit">
					{ACTION_LABELS[open]}
				</button>
				<button type="button" class="btn btn-ghost" onclick={() => (open = null)}>Cancel</button>
			</div>
		</form>
	{/if}
{/if}
