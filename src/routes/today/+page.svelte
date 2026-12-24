<script lang="ts">
	import KindTag from '#lib/components/KindTag.svelte';
	import ProgressMeter from '#lib/components/ProgressMeter.svelte';
	import ReadinessNote from '#lib/components/ReadinessNote.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { enhanced } from '#lib/enhance.ts';
	import { fmtAbv, fmtDay, fmtGravity, fmtPh, plural, relativeDay } from '#lib/format.ts';
	import type { AgendaEntry } from '#lib/server/services/dashboard.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.board);
	const year = $derived(b.today.slice(0, 4));
	const hour = $derived(
		Number(
			new Intl.DateTimeFormat('en-GB', {
				timeZone: data.user?.timeZone ?? 'UTC',
				hour: '2-digit',
				hourCycle: 'h23'
			}).format(new Date())
		)
	);
	const greeting = $derived(
		hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
	);
	const firstName = $derived(data.user?.displayName.split(' ')[0] ?? '');
	const groups = $derived([
		{ key: 'overdue', title: 'Overdue', items: b.agenda.overdue },
		{ key: 'today', title: 'Today', items: b.agenda.today },
		{ key: 'upcoming', title: 'Next 7 days', items: b.agenda.upcoming }
	]);
	const nothingToDo = $derived(
		b.agenda.overdue.length + b.agenda.today.length + b.agenda.upcoming.length === 0
	);
	const when = (e: AgendaEntry) =>
		e.bucket === 'overdue' ? `${plural(e.daysLate, 'day')} late` : relativeDay(e.dueOn, b.today);
</script>

<svelte:head><title>Today · Fermentry</title></svelte:head>

<div class="flex flex-wrap items-end justify-between gap-3">
	<div>
		<p class="eyebrow">{fmtDay(b.today)}</p>
		<h1 class="mt-1 text-3xl font-bold">{greeting}, {firstName}</h1>
	</div>
	<div class="flex gap-2">
		<a class="btn btn-secondary" href="/vessels">Vessel board</a>
		<a class="btn btn-primary" href="/batches/new">Plan a batch</a>
	</div>
</div>

{#if b.overruns.length || b.starts.some((s) => s.blockedBy)}
	<section class="mt-6 space-y-2" aria-label="Needs attention">
		{#each b.overruns as o (o.id)}
			<a
				href="/batches/{o.id}"
				class="flex items-start gap-3 rounded-xl border border-warn/30 bg-amber-soft px-4 py-3 text-sm hover:border-warn/60"
			>
				<span class="font-bold text-warn" aria-hidden="true">!</span>
				<span>
					<strong>{o.name}</strong> is {plural(o.daysOver, 'day')} past its expected end in {o.vesselName}.
					Extend the booking or package it.
				</span>
			</a>
		{/each}
		{#each b.starts.filter((s) => s.blockedBy) as s (s.id)}
			<a
				href="/batches/{s.id}"
				class="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm"
			>
				<span class="font-bold text-danger" aria-hidden="true">!</span>
				<span>
					<strong>{s.name}</strong> is due to start in {s.vesselName}, but {s.blockedBy} is still in it.
				</span>
			</a>
		{/each}
	</section>
{/if}

<div class="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
	<section class="panel p-5" aria-labelledby="agenda-title">
		<h2 id="agenda-title" class="text-xl font-bold">To do</h2>
		{#if nothingToDo}
			<p class="mt-3 text-sm text-muted">
				Nothing due this week. {b.active.length
					? 'Your batches are doing their thing.'
					: 'Plan a batch to get a schedule.'}
			</p>
		{/if}
		{#each groups as group (group.key)}
			{#if group.items.length}
				<h3
					class="mt-4 text-sm font-semibold {group.key === 'overdue'
						? 'text-danger'
						: group.key === 'today'
							? 'text-amber'
							: 'text-muted'}"
				>
					{group.title}
				</h3>
				<ul class="mt-1 divide-y divide-line" data-testid="agenda-{group.key}">
					{#each group.items as e (e.taskId)}
						<li class="flex items-start gap-3 py-2.5">
							<form method="POST" action="?/toggleTask" {@attach enhanced()}>
								<input type="hidden" name="id" value={e.taskId} />
								<input type="hidden" name="done" value="true" />
								<button
									type="submit"
									class="mt-0.5 size-5 rounded border-2 border-line bg-card hover:border-brand"
									aria-label="Done: {e.title} ({e.batch.name})"
								></button>
							</form>
							<div class="min-w-0 flex-1">
								<p class="text-sm font-medium">{e.title}</p>
								<p class="text-xs text-muted">
									<a class="link" href="/batches/{e.batch.id}">{e.batch.name}</a> · day {e.dayOffset}
									{#if e.notes}· {e.notes}{/if}
								</p>
							</div>
							<span
								class="shrink-0 text-xs {group.key === 'overdue'
									? 'font-semibold text-danger'
									: 'text-muted'}"
							>
								{when(e)}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		{/each}
	</section>

	<div class="space-y-6">
		<section class="panel p-5" aria-labelledby="starts-title">
			<h2 id="starts-title" class="text-xl font-bold">Coming up</h2>
			{#if b.starts.length === 0}
				<p class="mt-3 text-sm text-muted">No batches start in the next week.</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each b.starts as s (s.id)}
						<li class="flex items-center justify-between gap-3 py-2.5">
							<div class="min-w-0">
								<a class="font-medium hover:text-brand" href="/batches/{s.id}">{s.name}</a>
								<p class="text-xs text-muted">{s.vesselName}</p>
							</div>
							<span
								class="text-right text-xs {s.daysAway <= 0
									? 'font-semibold text-amber'
									: 'text-muted'}"
							>
								{s.daysAway < 0
									? `due ${relativeDay(s.plannedStart, b.today)}`
									: `starts ${relativeDay(s.plannedStart, b.today)}`}
								<span class="block">{fmtDay(s.plannedStart, year)}</span>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
		<section class="panel grid grid-cols-3 divide-x divide-line text-center" aria-label="Vessels">
			<a href="/vessels" class="p-4 hover:bg-paper">
				<span class="num block text-2xl font-bold">{b.vessels.inUse}</span>
				<span class="text-xs text-muted">vessels in use</span>
			</a>
			<a href="/vessels" class="p-4 hover:bg-paper">
				<span class="num block text-2xl font-bold text-ok">{b.vessels.free}</span>
				<span class="text-xs text-muted">free today</span>
			</a>
			<a href="/batches?view=finished" class="p-4 hover:bg-paper">
				<span class="num block text-2xl font-bold">{b.packagedCount}</span>
				<span class="text-xs text-muted">packaged</span>
			</a>
		</section>
	</div>
</div>

<section class="mt-8" aria-labelledby="active-title">
	<div class="flex items-baseline justify-between">
		<h2 id="active-title" class="text-xl font-bold">Fermenting now</h2>
		<a class="link text-sm" href="/batches">All batches</a>
	</div>
	{#if b.active.length === 0}
		<p class="panel mt-3 p-6 text-center text-sm text-muted">
			Nothing is fermenting. <a class="link" href="/batches/new">Plan a batch</a> and start it on brew
			day.
		</p>
	{:else}
		<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each b.active as a (a.id)}
				<a
					href="/batches/{a.id}"
					class="panel block space-y-3 p-5 transition hover:border-brand/40"
					data-testid="active-card"
				>
					<div class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							<h3 class="truncate text-lg font-bold">{a.name}</h3>
							<p class="text-xs text-muted">{a.vesselName} · day {a.day}</p>
						</div>
						<StatusBadge status={a.status} />
					</div>
					<div class="flex items-center gap-2"><KindTag kind={a.kind} /></div>
					{#if a.progress.currentGravity != null}
						<dl class="grid grid-cols-3 gap-2 text-center text-xs">
							<div class="rounded-lg bg-paper p-2">
								<dt class="text-muted">OG</dt>
								<dd class="num text-sm font-semibold">{fmtGravity(a.progress.og)}</dd>
							</div>
							<div class="rounded-lg bg-paper p-2">
								<dt class="text-muted">Now</dt>
								<dd class="num text-sm font-semibold">{fmtGravity(a.progress.currentGravity)}</dd>
							</div>
							<div class="rounded-lg bg-paper p-2">
								<dt class="text-muted">ABV</dt>
								<dd class="num text-sm font-semibold">{fmtAbv(a.progress.abv)}</dd>
							</div>
						</dl>
						{#if a.progress.gravityProgress != null}<ProgressMeter
								value={a.progress.gravityProgress}
							/>{/if}
					{:else if a.progress.latestPh != null}
						<p class="text-sm">
							pH <span class="num font-semibold">{fmtPh(a.progress.latestPh)}</span>
						</p>
					{/if}
					<ReadinessNote readiness={a.progress.readiness} message={a.progress.message} />
					<p class="text-xs {a.daysLeft < 0 ? 'font-semibold text-warn' : 'text-muted'}">
						{a.daysLeft < 0
							? `Expected end was ${relativeDay(a.expectedEnd, b.today)}`
							: `Vessel free ${relativeDay(a.expectedEnd, b.today)}`}
					</p>
				</a>
			{/each}
		</div>
	{/if}
</section>
