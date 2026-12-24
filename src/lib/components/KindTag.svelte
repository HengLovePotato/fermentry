<script lang="ts">
	import { KINDS, type BatchKind } from '#lib/domain/kinds.ts';

	let { kind }: { kind: BatchKind } = $props();
	const short: Record<BatchKind, string> = {
		beer: 'Beer',
		wine: 'Wine',
		cider: 'Cider',
		mead: 'Mead',
		kombucha: 'Kombucha',
		vegetables: 'Vegetables',
		hot_sauce: 'Hot sauce',
		other: 'Other'
	};
</script>

<span
	class="inline-flex rounded-md border border-line bg-paper px-2 py-0.5 text-xs font-medium text-muted"
	title={KINDS[kind].label}
>
	{short[kind]}
</span>
