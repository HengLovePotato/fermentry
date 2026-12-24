<script lang="ts">
	/** A labelled bar for gravity progress toward the target FG (0–100). */
	let { value, label = 'Progress to target' }: { value: number | null; label?: string } = $props();
	const pct = $derived(value == null ? 0 : Math.max(0, Math.min(100, value)));
</script>

<div>
	<div class="flex items-baseline justify-between text-xs text-muted">
		<span>{label}</span>
		<span class="num font-semibold text-ink">{value == null ? '–' : `${pct}%`}</span>
	</div>
	<div
		class="mt-1 h-2 overflow-hidden rounded-full bg-line/70"
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuenow={value ?? undefined}
	>
		<div
			class="h-full rounded-full {pct >= 100 ? 'bg-ok' : 'bg-amber'}"
			style="width: {pct}%"
		></div>
	</div>
</div>
