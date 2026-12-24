<script lang="ts">
	import { STATUS_LABELS, type BatchStatus } from '#lib/domain/status.ts';

	let { status }: { status: BatchStatus } = $props();

	// Literal class names so Tailwind generates them.
	const classes: Record<BatchStatus, string> = {
		planned: 'bg-planned-soft text-planned',
		fermenting: 'bg-fermenting-soft text-fermenting',
		conditioning: 'bg-conditioning-soft text-conditioning',
		packaged: 'bg-packaged-soft text-packaged',
		completed: 'bg-completed-soft text-completed',
		dumped: 'bg-dumped-soft text-dumped'
	};
</script>

<span
	class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold {classes[
		status
	]}"
	data-status={status}
>
	<span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
	{STATUS_LABELS[status]}
</span>
