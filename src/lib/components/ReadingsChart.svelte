<script lang="ts">
	/**
	 * Gravity (or pH) over time as an SVG line, with the target as a dashed line. The readings
	 * table on the same page carries the exact values for screen readers.
	 */
	import { fmtGravity, fmtPh } from '#lib/format.ts';

	interface Point {
		takenAt: string;
		gravity: number | null;
		ph: number | null;
	}

	let {
		readings,
		mode = 'gravity',
		target = null,
		startedAt = null
	}: {
		readings: Point[];
		mode?: 'gravity' | 'ph';
		target?: number | null;
		/** ISO instant of day 0; defaults to the first reading. */
		startedAt?: string | null;
	} = $props();

	const W = 640;
	const H = 220;
	const pad = { left: 52, right: 16, top: 14, bottom: 30 };

	const points = $derived(
		readings
			.map((r) => ({ t: new Date(r.takenAt).getTime(), v: mode === 'gravity' ? r.gravity : r.ph }))
			.filter((p): p is { t: number; v: number } => p.v != null)
			.sort((a, b) => a.t - b.t)
	);

	const t0 = $derived(startedAt ? new Date(startedAt).getTime() : (points[0]?.t ?? 0));
	const days = $derived(points.map((p) => (p.t - t0) / 86_400_000));
	const maxDay = $derived(Math.max(1, Math.ceil(Math.max(0, ...days))));

	const range = $derived.by(() => {
		const values = points.map((p) => p.v).concat(target != null ? [target] : []);
		let lo = Math.min(...values);
		let hi = Math.max(...values);
		const minSpan = mode === 'gravity' ? 0.01 : 0.5;
		if (hi - lo < minSpan) {
			const mid = (hi + lo) / 2;
			lo = mid - minSpan / 2;
			hi = mid + minSpan / 2;
		}
		const margin = (hi - lo) * 0.08;
		return { lo: lo - margin, hi: hi + margin };
	});

	const x = (day: number) => pad.left + (day / maxDay) * (W - pad.left - pad.right);
	const y = (v: number) =>
		pad.top + ((range.hi - v) / (range.hi - range.lo)) * (H - pad.top - pad.bottom);

	const fmt = (v: number) => (mode === 'gravity' ? fmtGravity(v) : fmtPh(v));
	const yTicks = $derived(
		Array.from({ length: 5 }, (_, i) => range.lo + ((range.hi - range.lo) * i) / 4)
	);
	const xTicks = $derived.by(() => {
		const step = maxDay <= 10 ? 1 : maxDay <= 30 ? 5 : maxDay <= 90 ? 10 : 30;
		const out: number[] = [];
		for (let d = 0; d <= maxDay; d += step) out.push(d);
		return out;
	});
	const path = $derived(
		points.map((p, i) => `${i ? 'L' : 'M'}${x(days[i]!).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
	);
	const label = $derived(
		points.length
			? `${mode === 'gravity' ? 'Gravity' : 'pH'} from ${fmt(points[0]!.v)} to ${fmt(points[points.length - 1]!.v)} over ${maxDay} days${target != null ? `, target ${fmt(target)}` : ''}.`
			: 'No readings yet.'
	);
</script>

{#if points.length === 0}
	<p class="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
		No {mode === 'gravity' ? 'gravity' : 'pH'} readings to chart yet.
	</p>
{:else}
	<svg viewBox="0 0 {W} {H}" class="h-auto w-full" role="img" aria-label={label}>
		{#each yTicks as tick (tick)}
			<line x1={pad.left} x2={W - pad.right} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />
			<text
				x={pad.left - 8}
				y={y(tick) + 4}
				text-anchor="end"
				class="fill-muted font-mono text-[11px]"
			>
				{fmt(tick)}
			</text>
		{/each}
		{#each xTicks as d (d)}
			<text x={x(d)} y={H - 10} text-anchor="middle" class="fill-muted text-[11px]">Day {d}</text>
		{/each}
		{#if target != null}
			<line
				data-testid="target-line"
				x1={pad.left}
				x2={W - pad.right}
				y1={y(target)}
				y2={y(target)}
				stroke="var(--color-ok)"
				stroke-width="1.5"
				stroke-dasharray="6 4"
			/>
			<text
				x={W - pad.right}
				y={y(target) - 6}
				text-anchor="end"
				class="fill-ok text-[11px] font-semibold"
			>
				Target {fmt(target)}
			</text>
		{/if}
		<path
			d={path}
			fill="none"
			stroke="var(--color-amber)"
			stroke-width="2.5"
			stroke-linejoin="round"
		/>
		{#each points as p, i (p.t)}
			<circle
				data-testid="point"
				cx={x(days[i]!)}
				cy={y(p.v)}
				r="4"
				fill="var(--color-card)"
				stroke="var(--color-amber)"
				stroke-width="2"
			>
				<title>Day {days[i]!.toFixed(1)}: {fmt(p.v)}</title>
			</circle>
		{/each}
	</svg>
{/if}
