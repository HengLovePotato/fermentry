<script lang="ts">
	import KindTag from '#lib/components/KindTag.svelte';
	import { fmtGravity, plural } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Recipes · Fermentry</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div>
		<h1 class="text-3xl font-bold">Recipes</h1>
		<p class="mt-1 text-muted">
			Reusable step schedules and targets. Batches copy them when planned.
		</p>
	</div>
	<a class="btn btn-primary" href="/recipes/new">New recipe</a>
</div>

{#if data.recipes.length === 0}
	<div class="panel mt-6 p-8 text-center">
		<p class="text-muted">
			No recipes yet. A recipe turns “dry hop on day 5” into a reminder on every batch.
		</p>
		<a class="btn btn-primary mt-4" href="/recipes/new">Write your first recipe</a>
	</div>
{:else}
	<ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.recipes as r (r.id)}
			<li>
				<a
					href="/recipes/{r.id}"
					class="panel block h-full space-y-2 p-5 transition hover:border-brand/40"
					data-testid="recipe-card"
				>
					<div class="flex items-start justify-between gap-2">
						<h2 class="text-lg font-bold">{r.name}</h2>
						<KindTag kind={r.kind} />
					</div>
					{#if r.style}<p class="text-sm text-muted">{r.style}</p>{/if}
					<p class="text-sm">
						{plural(r.durationDays, 'day')} · {plural(r.stepCount, 'step')}
						{#if r.targetOg}· OG {fmtGravity(r.targetOg)}{/if}
						{#if r.targetFg}→ {fmtGravity(r.targetFg)}{/if}
						{#if r.targetPh}· pH {r.targetPh}{/if}
					</p>
					<p class="text-xs text-muted">
						{r.batchCount ? `Used for ${plural(r.batchCount, 'batch', 'batches')}` : 'Not used yet'}
					</p>
				</a>
			</li>
		{/each}
	</ul>
{/if}
