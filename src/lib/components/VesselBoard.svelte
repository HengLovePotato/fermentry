<script lang="ts">
	/** A Gantt-style board: one row per vessel, one bar per batch booking, a line for today. */
	import { addDays, diffDays, type IsoDay } from '#lib/domain/dates.ts';
	import { STATUS_LABELS, type BatchStatus } from '#lib/domain/status.ts';
	import { fmtDay, fmtLiters } from '#lib/format.ts';

	interface Bar {
		batchId: string;
		name: string;
		status: BatchStatus;
		from: IsoDay;
		until: IsoDay;
		overrun?: boolean;
	}
	interface Row {
		vessel: { id: string; name: string; capacityLiters: number };
		bars: Bar[];
	}

	let { from, to, today, rows }: { from: IsoDay; to: IsoDay; today: IsoDay; rows: Row[] } =
		$props();

	const span = $derived(Math.max(1, diffDays(from, to)));
	const pct = (day: IsoDay) => (Math.max(0, Math.min(span, diffDays(from, day))) / span) * 100;
	const weeks = $derived(
		Array.from({ length: Math.floor(span / 7) + 1 }, (_, i) => addDays(from, i * 7)).filter(
			(d) => d < to
		)
	);
	const barClass: Record<BatchStatus, string> = {
		planned: 'border-planned/40 bg-planned-soft text-planned border-dashed',
		fermenting: 'border-fermenting/40 bg-fermenting-soft text-fermenting',
		conditioning: 'border-conditioning/40 bg-conditioning-soft text-conditioning',
		packaged: 'border-packaged/30 bg-packaged-soft/70 text-packaged',
		completed: 'border-completed/30 bg-completed-soft/70 text-completed',
		dumped: 'border-dumped/30 bg-dumped-soft/70 text-dumped'
	};
	const year = $derived(today.slice(0, 4));
</script>

<div class="overflow-x-auto">
	<div class="min-w-[640px]">
		<div class="grid grid-cols-[9rem_1fr] text-xs text-muted">
			<div></div>
			<div class="relative h-6">
				{#each weeks as w (w)}
					<span class="absolute top-0 -translate-x-1/2 whitespace-nowrap" style="left: {pct(w)}%">
						{fmtDay(w, year).slice(4)}
					</span>
				{/each}
			</div>
		</div>
		<ul class="divide-y divide-line rounded-xl border border-line bg-card">
			{#each rows as row (row.vessel.id)}
				<li class="grid grid-cols-[9rem_1fr] items-center" data-testid="board-row">
					<a
						href="/vessels/{row.vessel.id}"
						class="truncate px-3 py-3 text-sm font-medium hover:text-brand"
					>
						{row.vessel.name}
						<span class="block text-xs font-normal text-muted">
							{fmtLiters(row.vessel.capacityLiters)}
						</span>
					</a>
					<div class="relative h-12 border-l border-line">
						{#each weeks as w (w)}
							<span class="absolute inset-y-0 border-l border-line/60" style="left: {pct(w)}%"
							></span>
						{/each}
						<span
							class="absolute inset-y-0 z-10 w-0.5 bg-brand"
							style="left: {pct(today)}%"
							title="Today"
						></span>
						{#each row.bars as bar (bar.batchId)}
							<a
								href="/batches/{bar.batchId}"
								data-testid="board-bar"
								data-status={bar.status}
								data-overrun={bar.overrun ? 'true' : undefined}
								class="absolute top-2 bottom-2 flex items-center overflow-hidden rounded-md border px-2 text-xs font-semibold whitespace-nowrap hover:brightness-95 {barClass[
									bar.status
								]} {bar.overrun ? 'ring-2 ring-warn/60' : ''}"
								style="left: {pct(bar.from)}%; width: max({pct(bar.until) - pct(bar.from)}%, 6px)"
								title="{bar.name}: {STATUS_LABELS[bar.status]}, {fmtDay(
									bar.from,
									year
								)} → {bar.overrun ? 'past its expected end' : fmtDay(bar.until, year)}"
							>
								{bar.name}
							</a>
						{/each}
					</div>
				</li>
			{:else}
				<li class="px-4 py-6 text-center text-sm text-muted">No vessels yet.</li>
			{/each}
		</ul>
	</div>
</div>
