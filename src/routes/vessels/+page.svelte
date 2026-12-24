<script lang="ts">
	import VesselBoard from '#lib/components/VesselBoard.svelte';
	import { VESSEL_KINDS, VESSEL_KIND_LABELS } from '#lib/domain/kinds.ts';
	import { enhanced } from '#lib/enhance.ts';
	import { fmtDay, fmtLiters, relativeDay } from '#lib/format.ts';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const today = $derived(data.board.today);
	const year = $derived(today.slice(0, 4));
	const f = $derived(
		form as {
			form?: string;
			errors?: Record<string, string>;
			message?: string;
			values?: Record<string, string>;
			created?: string;
		} | null
	);
	const errors = $derived(f?.form === 'create' ? (f.errors ?? {}) : {});
	const values = $derived(f?.form === 'create' && f.errors ? (f.values ?? {}) : {});
	const welcome = $derived(page.url.searchParams.has('welcome') && data.vessels.length === 0);
</script>

<svelte:head><title>Vessels · Fermentry</title></svelte:head>

<h1 class="text-3xl font-bold">Vessels</h1>
<p class="mt-1 text-muted">Everything you ferment in, and when each one is busy.</p>

{#if welcome}
	<p class="mt-4 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm">
		Welcome! Start by adding the buckets, carboys, crocks and jars you own. Then plan your first
		batch into one of them.
	</p>
{/if}

<section class="mt-6" aria-labelledby="board-title">
	<div class="flex flex-wrap items-baseline justify-between gap-2">
		<h2 id="board-title" class="text-xl font-bold">Board</h2>
		<p class="text-xs text-muted">
			{fmtDay(data.board.from, year)} – {fmtDay(data.board.to, year)} ·
			<a class="link" href="?weeks={page.url.searchParams.get('weeks') === '16' ? 8 : 16}">
				{page.url.searchParams.get('weeks') === '16' ? 'Show 8 weeks' : 'Show 16 weeks'}
			</a>
		</p>
	</div>
	<div class="mt-3">
		<VesselBoard
			from={data.board.from}
			to={data.board.to}
			today={data.board.today}
			rows={data.board.rows}
		/>
	</div>
	<p class="mt-2 flex flex-wrap gap-3 text-xs text-muted">
		<span>
			<span
				class="inline-block size-2.5 rounded-sm border border-dashed border-planned bg-planned-soft"
			></span> planned
		</span>
		<span>
			<span class="inline-block size-2.5 rounded-sm bg-fermenting-soft ring-1 ring-fermenting/40"
			></span> fermenting
		</span>
		<span>
			<span
				class="inline-block size-2.5 rounded-sm bg-conditioning-soft ring-1 ring-conditioning/40"
			></span> conditioning
		</span>
		<span>
			<span class="inline-block size-2.5 rounded-sm bg-completed-soft ring-1 ring-completed/30"
			></span> finished
		</span>
		<span>
			<span class="inline-block size-2.5 rounded-sm bg-fermenting-soft ring-2 ring-warn/60"></span> past
			its expected end
		</span>
		<span><span class="inline-block h-2.5 w-0.5 bg-brand"></span> today</span>
	</p>
</section>

<div class="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
	<section aria-labelledby="list-title">
		<h2 id="list-title" class="text-xl font-bold">Your vessels</h2>
		{#if data.vessels.length === 0}
			<p class="panel mt-3 p-6 text-center text-sm text-muted">
				No vessels yet. Add one with the form.
			</p>
		{:else}
			<ul class="mt-3 grid gap-3 sm:grid-cols-2">
				{#each data.vessels as v (v.id)}
					<li>
						<a
							href="/vessels/{v.id}"
							class="panel block p-4 transition hover:border-brand/40"
							data-testid="vessel-card"
						>
							<div class="flex items-start justify-between gap-2">
								<p class="font-display text-lg font-bold">{v.name}</p>
								<span class="num text-sm text-muted">{fmtLiters(v.capacityLiters)}</span>
							</div>
							<p class="text-xs text-muted">{VESSEL_KIND_LABELS[v.kind]}</p>
							<p class="mt-3 text-sm">
								{#if v.current}
									<span class="font-medium text-fermenting">In use</span> by {v.current.name},
									{v.current.overrun
										? 'past its expected end'
										: `free ${relativeDay(v.freeFrom, today)}`}
								{:else}
									<span class="font-medium text-ok">Free now</span>
								{/if}
							</p>
							{#if v.next}
								<p class="text-xs text-muted">
									Next: {v.next.name} from {fmtDay(v.next.from, year)}
								</p>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if data.archived.length}
			<details class="mt-4">
				<summary class="cursor-pointer text-sm text-muted">{data.archived.length} archived</summary>
				<ul class="mt-2 space-y-1 text-sm">
					{#each data.archived as v (v.id)}<li>
							<a class="link" href="/vessels/{v.id}">{v.name}</a>
						</li>{/each}
				</ul>
			</details>
		{/if}
	</section>

	<form
		method="POST"
		action="?/create"
		class="panel h-fit space-y-4 p-5"
		novalidate
		{@attach enhanced()}
	>
		<h2 class="text-xl font-bold">Add a vessel</h2>
		{#if f?.form === 'create' && f.created}<p class="text-sm font-medium text-ok" role="status">
				Added {f.created}.
			</p>{/if}
		{#if f?.form === 'create' && f.message && !Object.keys(errors).length}<p
				class="text-sm text-danger"
				role="alert"
			>
				{f.message}
			</p>{/if}
		<div>
			<label class="label" for="vessel-name">Name</label>
			<input
				class="input"
				id="vessel-name"
				name="name"
				placeholder="Glass carboy"
				value={values.name ?? ''}
				aria-invalid={errors.name ? 'true' : undefined}
			/>
			{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
		</div>
		<div class="grid grid-cols-2 gap-3">
			<div>
				<label class="label" for="vessel-kind">Type</label>
				<select class="input" id="vessel-kind" name="kind">
					{#each VESSEL_KINDS as k (k)}<option value={k} selected={values.kind === k}>
							{VESSEL_KIND_LABELS[k]}
						</option>{/each}
				</select>
			</div>
			<div>
				<label class="label" for="vessel-capacity">Capacity (L)</label>
				<input
					class="input num"
					id="vessel-capacity"
					name="capacityLiters"
					type="number"
					step="0.1"
					min="0.1"
					value={values.capacityLiters ?? ''}
					aria-invalid={errors.capacityLiters ? 'true' : undefined}
				/>
				{#if errors.capacityLiters}<p class="field-error">{errors.capacityLiters}</p>{/if}
			</div>
		</div>
		<div>
			<label class="label" for="vessel-notes">Notes</label>
			<input
				class="input"
				id="vessel-notes"
				name="notes"
				value={values.notes ?? ''}
				placeholder="Optional"
			/>
		</div>
		<button class="btn btn-primary" type="submit">Add vessel</button>
	</form>
</div>
