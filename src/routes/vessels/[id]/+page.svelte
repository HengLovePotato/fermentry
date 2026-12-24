<script lang="ts">
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { todayIn } from '#lib/domain/dates.ts';
	import { VESSEL_KINDS, VESSEL_KIND_LABELS } from '#lib/domain/kinds.ts';
	import { enhanced } from '#lib/enhance.ts';
	import { fmtDay, fmtLiters, plural, relativeDay } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const v = $derived(data.vessel);
	const today = $derived(todayIn(data.user?.timeZone ?? 'UTC'));
	const year = $derived(today.slice(0, 4));
	const f = $derived(
		form as {
			form?: string;
			errors?: Record<string, string>;
			message?: string;
			values?: Record<string, string>;
			saved?: boolean;
		} | null
	);
	const errors = $derived(f?.form === 'save' ? (f.errors ?? {}) : {});
	const val = (name: string, fallback: unknown) =>
		(f?.form === 'save' && f.errors ? f.values?.[name] : undefined) ??
		(fallback == null ? '' : String(fallback));
</script>

<svelte:head><title>{v.name} · Fermentry</title></svelte:head>

<a class="link text-sm" href="/vessels">← Vessels</a>
<header class="mt-2 flex flex-wrap items-start justify-between gap-3">
	<div>
		<h1 class="text-3xl font-bold">{v.name}</h1>
		<p class="mt-1 text-muted">
			{VESSEL_KIND_LABELS[v.kind]} · {fmtLiters(v.capacityLiters)}{v.archived ? ' · archived' : ''}
		</p>
	</div>
	{#if !v.archived}
		<a class="btn btn-primary" href="/batches/new?vessel={v.id}&start={v.freeFrom}">
			Plan a batch here
		</a>
	{/if}
</header>

<div class="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
	<div class="space-y-6">
		<section class="panel p-5" aria-labelledby="now-title">
			<h2 id="now-title" class="text-xl font-bold">Bookings</h2>
			<p class="mt-2 text-sm">
				{#if v.current}
					In use by <a class="link" href="/batches/{v.current.batchId}">{v.current.name}</a>.
					{#if v.current.overrun}
						It is past its expected end, so the vessel is busy until you package it or extend the
						booking.
					{:else}
						Free {relativeDay(v.freeFrom, today)} ({fmtDay(v.freeFrom, year)}).
					{/if}
				{:else}
					<span class="font-medium text-ok">Free now.</span>
				{/if}
			</p>
			{#if v.bookings.length}
				<ul class="mt-3 divide-y divide-line">
					{#each v.bookings as b (b.batchId)}
						<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
							<a class="font-medium hover:text-brand" href="/batches/{b.batchId}">{b.name}</a>
							<span class="flex items-center gap-2 text-xs text-muted">
								{fmtDay(b.from, year)} → {fmtDay(b.until, year)}
								<StatusBadge status={b.status} />
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if !v.archived && v.freeWindows.length}
				<h3 class="mt-4 text-sm font-semibold">Free in the next four months</h3>
				<ul class="mt-1 space-y-1 text-sm text-muted" data-testid="free-windows">
					{#each v.freeWindows as w (w.from)}
						<li>
							{fmtDay(w.from, year)}
							{w.until ? `→ ${fmtDay(w.until, year)} (${plural(w.days ?? 0, 'day')})` : 'onwards'}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="panel p-5" aria-labelledby="history-title">
			<h2 id="history-title" class="text-xl font-bold">History</h2>
			{#if v.history.length === 0}
				<p class="mt-2 text-sm text-muted">No finished batches in this vessel yet.</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each v.history as h (h.batchId)}
						<li class="flex flex-wrap items-center justify-between gap-2 py-2.5">
							<a class="font-medium hover:text-brand" href="/batches/{h.batchId}">{h.name}</a>
							<span class="flex items-center gap-2 text-xs text-muted">
								{fmtDay(h.from, year)} → {fmtDay(h.until, year)}
								<StatusBadge status={h.status} />
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>

	<div class="space-y-6">
		<form method="POST" action="?/save" class="panel space-y-4 p-5" novalidate {@attach enhanced()}>
			<h2 class="text-xl font-bold">Details</h2>
			{#if f?.form === 'save' && f.saved}<p class="text-sm font-medium text-ok" role="status">
					Saved.
				</p>{/if}
			{#if f?.form === 'save' && f.message && !Object.keys(errors).length}<p
					class="text-sm text-danger"
					role="alert"
				>
					{f.message}
				</p>{/if}
			<div>
				<label class="label" for="name">Name</label>
				<input
					class="input"
					id="name"
					name="name"
					value={val('name', v.name)}
					aria-invalid={errors.name ? 'true' : undefined}
				/>
				{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
			</div>
			<div class="grid grid-cols-2 gap-3">
				<div>
					<label class="label" for="kind">Type</label>
					<select class="input" id="kind" name="kind" value={val('kind', v.kind)}>
						{#each VESSEL_KINDS as k (k)}<option value={k}>{VESSEL_KIND_LABELS[k]}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="capacityLiters">Capacity (L)</label>
					<input
						class="input num"
						id="capacityLiters"
						name="capacityLiters"
						type="number"
						step="0.1"
						value={val('capacityLiters', v.capacityLiters)}
						aria-invalid={errors.capacityLiters ? 'true' : undefined}
					/>
					{#if errors.capacityLiters}<p class="field-error">{errors.capacityLiters}</p>{/if}
				</div>
			</div>
			<div>
				<label class="label" for="notes">Notes</label>
				<textarea class="input" id="notes" name="notes" rows="3">{val('notes', v.notes)}</textarea>
			</div>
			<button class="btn btn-primary" type="submit">Save</button>
		</form>

		<section class="panel space-y-3 p-5">
			<h2 class="text-lg font-bold">{v.archived ? 'Archived' : 'Retire this vessel'}</h2>
			<p class="text-sm text-muted">
				{v.archived
					? 'Archived vessels keep their history but take no new batches.'
					: 'Archive a vessel you no longer use; its history stays. A vessel that never held a batch can be deleted.'}
			</p>
			{#if f?.form === 'archive' || f?.form === 'delete'}
				{#if f.message}<p class="text-sm text-danger" role="alert">{f.message}</p>{/if}
			{/if}
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/archive" {@attach enhanced()}>
					<input type="hidden" name="archived" value={v.archived ? 'false' : 'true'} />
					<button class="btn btn-secondary" type="submit">
						{v.archived ? 'Restore' : 'Archive'}
					</button>
				</form>
				<form method="POST" action="?/delete" {@attach enhanced()}>
					<button class="btn btn-danger" type="submit">Delete</button>
				</form>
			</div>
		</section>
	</div>
</div>
