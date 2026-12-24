<script lang="ts">
	let { size = 28 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
	<rect width="32" height="32" rx="8" fill="var(--color-brand)" />
	<path
		d="M11 6h10v3l-1 1v3.5c2.4 1.3 4 3.8 4 6.7V24a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-3.8c0-2.9 1.6-5.4 4-6.7V10l-1-1Z"
		fill="#f6efe0"
	/>
	<path d="M8.6 19h14.8v5a3 3 0 0 1-3 3h-8.8a3 3 0 0 1-3-3Z" fill="var(--color-amber)" />
	<circle cx="13" cy="22" r="1.2" fill="#f6efe0" />
	<circle cx="18" cy="20.5" r="0.9" fill="#f6efe0" />
	<circle cx="16.5" cy="24" r="0.7" fill="#f6efe0" />
</svg>
