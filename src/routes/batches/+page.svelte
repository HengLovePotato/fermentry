<script lang="ts">
	import KindTag from '#lib/components/KindTag.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { todayIn } from '#lib/domain/dates.ts';
	import { fmtDay, fmtLiters, relativeDay } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const today = $derived(todayIn(data.user?.timeZone ?? 'UTC'));
	const year = $derived(today.slice(0, 4));
	const tabs = [
		{ view: 'active', label: 'Fermenting' },
		{ view: 'planned', label: 'Planned' },
		{ view: 'finished', label: 'Finished' },
		{ view: 'all', label: 'All' }
	];
	const empty: Record<string, string> = {
		active: 'Nothing is fermenting or conditioning right now.',
		planned: 'No batches are planned.',
		finished: 'No finished batches yet.',
		all: 'No batches yet.'
	};
</script>

<svelte:head><title>Batches · Fermentry</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-3xl font-bold">Batches</h1>
	<a class="btn btn-primary" href="/batches/new">Plan a batch</a>
</div>

<nav class="mt-5 flex gap-1 overflow-x-auto border-b border-line" aria-label="Batch views">
	{#each tabs as tab (tab.view)}
		<a
			href="/batches?view={tab.view}"
			class="-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap {data.view ===
			tab.view
				? 'border-brand text-brand'
				: 'border-transparent text-muted hover:text-ink'}"
			aria-current={data.view === tab.view ? 'page' : undefined}
		>
			{tab.label}
		</a>
	{/each}
</nav>

{#if data.batches.length === 0}
	<div class="panel mt-6 p-8 text-center">
		<p class="text-muted">{empty[data.view] ?? empty.all}</p>
		<a class="btn btn-primary mt-4" href="/batches/new">Plan a batch</a>
	</div>
{:else}
	<ul class="mt-4 grid gap-3">
		{#each data.batches as b (b.id)}
			<li>
				<a
					href="/batches/{b.id}"
					class="panel flex flex-wrap items-center gap-x-4 gap-y-2 p-4 transition hover:border-brand/40"
					data-testid="batch-row"
				>
					<div class="min-w-0 flex-1 basis-56">
						<p class="truncate font-display text-lg font-bold">{b.name}</p>
						<p class="text-xs text-muted">
							{b.vessel.name} · {fmtLiters(b.volumeLiters)}{b.recipe ? ` · ${b.recipe.name}` : ''}
						</p>
					</div>
					<KindTag kind={b.kind} />
					<StatusBadge status={b.status} />
					<p class="w-40 text-right text-xs text-muted">
						{#if b.status === 'planned'}
							Starts {relativeDay(b.plannedStart, today)}<br />{fmtDay(b.plannedStart, year)}
						{:else if b.status === 'fermenting' || b.status === 'conditioning'}
							Day {b.day}<br />vessel free {relativeDay(b.booking.until, today)}
						{:else if b.status === 'packaged'}
							Packaged {fmtDay(b.packagedOn, year)}
						{:else}
							{b.status === 'dumped' ? 'Dumped' : 'Finished'} {fmtDay(b.finishedOn, year)}
						{/if}
					</p>
				</a>
			</li>
		{/each}
	</ul>
{/if}
