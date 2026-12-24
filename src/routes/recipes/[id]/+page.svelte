<script lang="ts">
	import KindTag from '#lib/components/KindTag.svelte';
	import RecipeForm from '#lib/components/RecipeForm.svelte';
	import { KINDS } from '#lib/domain/kinds.ts';
	import { enhanced } from '#lib/enhance.ts';
	import { fmtGravity, fmtPh, plural } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.recipe);
	const f = $derived(
		form as {
			form?: string;
			errors?: Record<string, string>;
			message?: string;
			values?: Record<string, unknown>;
			saved?: boolean;
		} | null
	);
	const failed = $derived(f?.form === 'save' && !!f.errors);
	let editing = $state(false);
	$effect(() => {
		if (failed) editing = true;
		if (f?.saved) editing = false;
	});
	let confirmDelete = $state(false);
</script>

<svelte:head><title>{r.name} · Fermentry</title></svelte:head>

<a class="link text-sm" href="/recipes">← Recipes</a>
<header class="mt-2 flex flex-wrap items-start justify-between gap-3">
	<div>
		<h1 class="text-3xl font-bold">{r.name}</h1>
		<div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
			<KindTag kind={r.kind} />
			{#if r.style}<span>{r.style}</span>{/if}
			<span>· books {plural(r.durationDays, 'day')}</span>
			<span>
				· {r.batchCount ? `used for ${plural(r.batchCount, 'batch', 'batches')}` : 'not used yet'}
			</span>
		</div>
	</div>
	<div class="flex gap-2">
		<button class="btn btn-secondary" type="button" onclick={() => (editing = !editing)}>
			{editing ? 'Close editor' : 'Edit'}
		</button>
		<a class="btn btn-primary" href="/batches/new?recipe={r.id}">Plan a batch</a>
	</div>
</header>

{#if f?.saved}<p
		class="mt-4 rounded-lg bg-completed-soft px-3 py-2 text-sm font-medium text-ok"
		role="status"
	>
		Recipe saved. Existing batches keep their own schedules.
	</p>{/if}

{#if editing}
	<div class="mt-6">
		{#key f}
			<RecipeForm
				action="?/save"
				initial={failed ? (f?.values as never) : r}
				errors={failed ? (f?.errors ?? {}) : {}}
				message={failed ? (f?.message ?? null) : null}
			/>
		{/key}
	</div>
{:else}
	<div class="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
		<section class="panel p-5" aria-labelledby="targets-title">
			<h2 id="targets-title" class="text-xl font-bold">Targets</h2>
			<dl class="mt-3 grid grid-cols-2 gap-3 text-sm">
				{#if KINDS[r.kind].tracksGravity || r.targetOg || r.targetFg}
					<div>
						<dt class="text-muted">OG</dt>
						<dd class="num font-semibold">{fmtGravity(r.targetOg)}</dd>
					</div>
					<div>
						<dt class="text-muted">FG</dt>
						<dd class="num font-semibold">{fmtGravity(r.targetFg)}</dd>
					</div>
				{/if}
				{#if KINDS[r.kind].tracksPh || r.targetPh}
					<div>
						<dt class="text-muted">pH</dt>
						<dd class="num font-semibold">{fmtPh(r.targetPh)}</dd>
					</div>
				{/if}
				<div>
					<dt class="text-muted">Temperature</dt>
					<dd class="num font-semibold">{r.tempMinC ?? '–'}–{r.tempMaxC ?? '–'} °C</dd>
				</div>
			</dl>
			{#if r.notes}<p class="mt-4 text-sm whitespace-pre-line">{r.notes}</p>{/if}
		</section>
		<section class="panel p-5" aria-labelledby="steps-title">
			<h2 id="steps-title" class="text-xl font-bold">Step schedule</h2>
			{#if r.steps.length === 0}
				<p class="mt-2 text-sm text-muted">No steps yet.</p>
			{:else}
				<ol class="mt-3 space-y-2">
					{#each r.steps as s (s.id)}
						<li class="flex gap-3">
							<span
								class="num w-14 shrink-0 rounded-md bg-paper px-2 py-1 text-center text-xs font-semibold"
							>
								Day {s.dayOffset}
							</span>
							<div>
								<p class="text-sm font-medium">{s.title}</p>
								{#if s.notes}<p class="text-xs text-muted">{s.notes}</p>{/if}
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	</div>
{/if}

<section class="mt-6">
	{#if !confirmDelete}
		<button class="btn btn-ghost text-danger" type="button" onclick={() => (confirmDelete = true)}>
			Delete recipe…
		</button>
	{:else}
		<form
			method="POST"
			action="?/delete"
			class="flex flex-wrap items-center gap-2"
			{@attach enhanced()}
		>
			<span class="text-sm text-muted">Batches made from it keep their schedules.</span>
			<button class="btn btn-danger" type="submit">Delete “{r.name}”</button>
			<button class="btn btn-ghost" type="button" onclick={() => (confirmDelete = false)}>
				Cancel
			</button>
		</form>
	{/if}
</section>
