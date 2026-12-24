<script lang="ts">
	import type { Readiness } from '#lib/domain/readings.ts';

	let { readiness, message }: { readiness: Readiness; message: string } = $props();
	const tone = $derived(
		readiness === 'stable' && /stuck/.test(message)
			? 'border-warn/30 bg-amber-soft text-warn'
			: readiness === 'stable' || readiness === 'ph_reached'
				? 'border-ok/30 bg-completed-soft text-ok'
				: readiness === 'no_readings'
					? 'border-line bg-paper text-muted'
					: 'border-fermenting/20 bg-fermenting-soft text-fermenting'
	);
</script>

<p class="rounded-lg border px-3 py-2 text-sm font-medium {tone}" data-readiness={readiness}>
	{message}
</p>
