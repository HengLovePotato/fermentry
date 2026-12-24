<script lang="ts">
	import KindTag from '#lib/components/KindTag.svelte';
	import ProgressMeter from '#lib/components/ProgressMeter.svelte';
	import ReadingForm from '#lib/components/ReadingForm.svelte';
	import ReadingsChart from '#lib/components/ReadingsChart.svelte';
	import ReadinessNote from '#lib/components/ReadinessNote.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import TaskList from '#lib/components/TaskList.svelte';
	import TransitionPanel from '#lib/components/TransitionPanel.svelte';
	import { addDays, zonedLocalToUtc } from '#lib/domain/dates.ts';
	import { KINDS } from '#lib/domain/kinds.ts';
	import { STATUS_LABELS, type BatchStatus } from '#lib/domain/status.ts';
	import { enhanced } from '#lib/enhance.ts';
	import {
		fmtAbv,
		fmtDateTime,
		fmtDay,
		fmtGravity,
		fmtLiters,
		fmtPh,
		fmtTemp,
		plural,
		relativeDay
	} from '#lib/format.ts';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const b = $derived(data.batch);
	const p = $derived(b.progress);
	const tz = $derived(data.user?.timeZone ?? 'UTC');
	const year = $derived(data.today.slice(0, 4));
	const kind = $derived(KINDS[b.kind]);
	const started = $derived(b.status !== 'planned');
	const finished = $derived(b.status === 'completed' || b.status === 'dumped');

	type Failure = {
		form?: string;
		errors?: Record<string, string>;
		message?: string;
		values?: Record<string, string>;
	};
	const failure = $derived((form ?? null) as (Failure & { done?: string; saved?: boolean }) | null);
	const errorsFor = (name: string) => (failure?.form === name ? (failure.errors ?? {}) : {});
	const messageFor = (name: string) =>
		failure?.form === name && failure.errors ? failure.message : null;
	const failedTo = $derived(
		failure?.form === 'transition' && failure.errors
			? ((failure.values?.to ?? null) as BatchStatus | null)
			: null
	);
	const chartMode = $derived<'gravity' | 'ph'>(
		kind.tracksGravity || (!kind.tracksPh && b.readings.some((r) => r.gravity != null))
			? 'gravity'
			: 'ph'
	);
	const startedAt = $derived(
		b.startedOn ? zonedLocalToUtc(`${b.startedOn}T00:00`, tz).toISOString() : null
	);
	const readingsNewestFirst = $derived([...b.readings].reverse());
	const flash = $derived(
		page.url.searchParams.has('planned')
			? 'Batch planned and vessel booked.'
			: failure?.done
				? `Moved to ${STATUS_LABELS[failure.done as BatchStatus].toLowerCase()}.`
				: null
	);
</script>

<svelte:head><title>{b.name} · Fermentry</title></svelte:head>

<a
	class="link text-sm"
	href="/batches?view={finished || b.status === 'packaged'
		? 'finished'
		: b.status === 'planned'
			? 'planned'
			: 'active'}"
>
	← Batches
</a>

<header class="mt-2 flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<h1 class="text-3xl font-bold break-words">{b.name}</h1>
		<div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
			<StatusBadge status={b.status} />
			<KindTag kind={b.kind} />
			<span>
				<a class="link" href="/vessels/{b.vessel.id}">{b.vessel.name}</a> · {fmtLiters(
					b.volumeLiters
				)}
			</span>
			{#if b.recipe}<span>
					· <a class="link" href="/recipes/{b.recipe.id}">{b.recipe.name}</a>
				</span>{/if}
			{#if b.day != null}<span class="font-semibold text-ink">· Day {b.day}</span>{/if}
		</div>
	</div>
	<a class="btn btn-secondary btn-sm" href="/batches/{b.id}/edit">Edit</a>
</header>

{#if flash}
	<p class="mt-4 rounded-lg bg-completed-soft px-3 py-2 text-sm font-medium text-ok" role="status">
		{flash}
	</p>
{/if}
{#if b.warnings.length}
	<ul class="mt-4 space-y-2" aria-label="Warnings">
		{#each b.warnings as w (w)}
			<li class="rounded-lg border border-warn/30 bg-amber-soft px-3 py-2 text-sm text-warn">
				{w}
			</li>
		{/each}
	</ul>
{/if}

<div class="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
	<div class="space-y-6">
		<section class="panel p-5" aria-labelledby="next-title">
			<h2 id="next-title" class="text-xl font-bold">Next step</h2>
			<div class="mt-3">
				<TransitionPanel
					allowed={b.allowedTransitions}
					today={data.today}
					currentVesselId={b.vessel.id}
					vessels={data.vessels}
					errors={errorsFor('transition')}
					message={messageFor('transition')}
					{failedTo}
				/>
			</div>
		</section>

		<section class="panel p-5" aria-labelledby="progress-title">
			<h2 id="progress-title" class="text-xl font-bold">Progress</h2>
			<dl class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
				{#if chartMode === 'gravity'}
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Original gravity</dt>
						<dd class="num text-xl font-semibold">{fmtGravity(p.og)}</dd>
					</div>
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Current</dt>
						<dd class="num text-xl font-semibold">{fmtGravity(p.currentGravity)}</dd>
					</div>
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">
							{b.status === 'packaged' || b.status === 'completed' ? 'ABV' : 'ABV so far'}
						</dt>
						<dd class="num text-xl font-semibold">{fmtAbv(p.abv)}</dd>
					</div>
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Attenuation</dt>
						<dd class="num text-xl font-semibold">
							{p.attenuation == null ? '–' : `${p.attenuation}%`}
						</dd>
					</div>
				{:else}
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Latest pH</dt>
						<dd class="num text-xl font-semibold">{fmtPh(p.latestPh)}</dd>
					</div>
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Target pH</dt>
						<dd class="num text-xl font-semibold">{fmtPh(b.targetPh)}</dd>
					</div>
				{/if}
				<div class="rounded-xl bg-paper p-3">
					<dt class="text-xs text-muted">Temperature</dt>
					<dd class="num text-xl font-semibold">{fmtTemp(p.latestTemperatureC)}</dd>
				</div>
				{#if b.tempMinC != null || b.tempMaxC != null}
					<div class="rounded-xl bg-paper p-3">
						<dt class="text-xs text-muted">Range</dt>
						<dd class="num text-xl font-semibold">{b.tempMinC ?? '–'}–{b.tempMaxC ?? '–'} °C</dd>
					</div>
				{/if}
			</dl>
			<div class="mt-4 space-y-3">
				{#if chartMode === 'gravity' && p.gravityProgress != null}
					<ProgressMeter value={p.gravityProgress} label="To target FG {fmtGravity(b.targetFg)}" />
				{/if}
				<ReadinessNote readiness={p.readiness} message={p.message} />
				{#if p.daysToTarget != null && !finished}
					<p class="text-xs text-muted">
						At {p.dropPerDay} points a day, about {plural(p.daysToTarget, 'day')} to the target. A rough
						estimate: fermentation slows near the end.
					</p>
				{/if}
			</div>
			<div class="mt-5">
				<ReadingsChart
					readings={b.readings}
					mode={chartMode}
					target={chartMode === 'gravity' ? b.targetFg : b.targetPh}
					{startedAt}
				/>
			</div>
		</section>

		<section class="panel p-5" aria-labelledby="readings-title">
			<h2 id="readings-title" class="text-xl font-bold">Readings</h2>
			{#if !finished}
				<div class="mt-4">
					{#key b.readings.length}
						<ReadingForm
							tracksGravity={kind.tracksGravity}
							tracksPh={kind.tracksPh}
							defaultTakenAt={data.nowLocal}
							errors={errorsFor('reading')}
							values={failure?.form === 'reading' && failure.errors ? (failure.values ?? {}) : {}}
							message={messageFor('reading') && !Object.keys(errorsFor('reading')).length
								? messageFor('reading')
								: null}
						/>
					{/key}
				</div>
			{/if}
			{#if b.readings.length}
				<div class="mt-5 overflow-x-auto">
					<table class="w-full text-sm">
						<thead class="text-left text-xs text-muted">
							<tr>
								<th class="py-2 pr-3 font-medium">When</th>
								<th class="py-2 pr-3 font-medium">Gravity</th>
								<th class="py-2 pr-3 font-medium">pH</th>
								<th class="py-2 pr-3 font-medium">Temp</th>
								<th class="py-2 pr-3 font-medium">Note</th>
								<th class="py-2"><span class="sr-only">Actions</span></th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each readingsNewestFirst as r (r.id)}
								<tr data-testid="reading-row">
									<td class="py-2 pr-3 whitespace-nowrap">{fmtDateTime(r.takenAt, tz)}</td>
									<td class="num py-2 pr-3">{fmtGravity(r.gravity)}</td>
									<td class="num py-2 pr-3">{fmtPh(r.ph)}</td>
									<td
										class="num py-2 pr-3 {r.temperatureC != null &&
										((b.tempMinC != null && r.temperatureC < b.tempMinC) ||
											(b.tempMaxC != null && r.temperatureC > b.tempMaxC))
											? 'font-semibold text-warn'
											: ''}"
									>
										{fmtTemp(r.temperatureC)}
									</td>
									<td class="py-2 pr-3 text-muted">{r.note ?? ''}</td>
									<td class="py-2 text-right">
										<form method="POST" action="?/deleteReading" {@attach enhanced()}>
											<input type="hidden" name="id" value={r.id} />
											<button
												class="btn btn-ghost btn-sm px-2"
												type="submit"
												aria-label="Delete reading from {fmtDateTime(r.takenAt, tz)}"
											>
												✕
											</button>
										</form>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
	</div>

	<div class="space-y-6">
		<section class="panel p-5" aria-labelledby="schedule-title">
			<h2 id="schedule-title" class="text-xl font-bold">Schedule</h2>
			<p class="mt-1 text-xs text-muted">
				{started
					? `Day 0 was ${fmtDay(b.startedOn, year)}.`
					: `Dates assume a start on ${fmtDay(b.plannedStart, year)}; they move if you start on another day.`}
			</p>
			<div class="mt-2">
				<TaskList tasks={b.tasks} today={data.today} {started} editable={!finished} />
			</div>
			{#if !finished}
				<form
					method="POST"
					action="?/task"
					class="mt-4 space-y-2 border-t border-line pt-4"
					novalidate
					{@attach enhanced()}
				>
					<p class="text-sm font-semibold">Add a step</p>
					<div class="grid grid-cols-[1fr_9.5rem] gap-2">
						<div>
							<label class="sr-only" for="task-title">Step</label>
							<input
								class="input"
								id="task-title"
								name="title"
								placeholder="e.g. Add finings"
								aria-invalid={errorsFor('task').title ? 'true' : undefined}
							/>
						</div>
						<div>
							<label class="sr-only" for="task-due">Due</label>
							<input
								class="input"
								id="task-due"
								name="dueOn"
								type="date"
								value={data.today}
								aria-invalid={errorsFor('task').dueOn ? 'true' : undefined}
							/>
						</div>
					</div>
					{#each Object.values(errorsFor('task')) as e (e)}<p class="field-error">{e}</p>{/each}
					<button class="btn btn-secondary btn-sm" type="submit">Add step</button>
				</form>
			{/if}
		</section>

		<section class="panel p-5" aria-labelledby="booking-title">
			<h2 id="booking-title" class="text-xl font-bold">Vessel booking</h2>
			<p class="mt-2 text-sm">
				{b.vessel.name}: <span class="font-medium">{fmtDay(b.booking.from, year)}</span> →
				<span class="font-medium">{fmtDay(b.booking.until, year)}</span>
				{#if data.holdsVessel}<span class="text-muted">
						(free {relativeDay(b.booking.until, data.today)})
					</span>{/if}
			</p>
			{#if data.holdsVessel}
				<form
					method="POST"
					action="?/extend"
					class="mt-3 flex flex-wrap items-end gap-2"
					novalidate
					{@attach enhanced()}
				>
					<div>
						<label class="label" for="expectedEnd">Free again on</label>
						<input
							class="input"
							id="expectedEnd"
							name="expectedEnd"
							type="date"
							min={addDays(b.booking.from, 1)}
							value={b.booking.until}
							aria-invalid={errorsFor('extend').expectedEnd ? 'true' : undefined}
						/>
					</div>
					<button class="btn btn-secondary" type="submit">Update booking</button>
					{#if errorsFor('extend').expectedEnd}<p class="field-error w-full">
							{errorsFor('extend').expectedEnd}
						</p>{/if}
					{#if failure?.form === 'extend' && failure.saved}<p
							class="w-full text-xs text-ok"
							role="status"
						>
							Booking updated.
						</p>{/if}
				</form>
			{/if}
		</section>

		<section class="panel p-5" aria-labelledby="timeline-title">
			<h2 id="timeline-title" class="text-xl font-bold">Timeline</h2>
			<ol class="mt-3 space-y-3 border-l-2 border-line pl-4">
				{#each b.events as e (e.id)}
					<li class="relative">
						<span
							class="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-brand"
							aria-hidden="true"
						></span>
						<p class="text-sm font-medium">
							{e.from ? STATUS_LABELS[e.to] : 'Planned'}
							<span class="font-normal text-muted">· {fmtDay(e.on, year)}</span>
						</p>
						{#if e.fromVessel && e.toVessel}<p class="text-xs text-muted">
								Racked from {e.fromVessel} to {e.toVessel}
							</p>{/if}
						{#if e.note}<p class="text-xs text-muted">{e.note}</p>{/if}
					</li>
				{/each}
			</ol>
		</section>

		{#if b.notes}
			<section class="panel p-5" aria-labelledby="notes-title">
				<h2 id="notes-title" class="text-xl font-bold">Notes</h2>
				<p class="mt-2 text-sm whitespace-pre-line">{b.notes}</p>
			</section>
		{/if}
	</div>
</div>
