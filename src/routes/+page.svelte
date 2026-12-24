<script lang="ts">
	import Logo from '#lib/components/Logo.svelte';

	const features = [
		{
			title: 'Vessels that never double-book',
			body: 'Plan batches into buckets, carboys, crocks and jars. Fermentry refuses overlapping bookings, warns about headspace, and tells you the next day a vessel is free for as long as you need it.'
		},
		{
			title: 'A schedule that follows the batch',
			body: 'Recipes carry day-by-day steps: dry hop on day 5, burp the jar on day 2, cold crash on day 18. Start a batch early or late and every date moves with it.'
		},
		{
			title: 'Readings that tell you when it’s done',
			body: 'Log gravity, pH and temperature. See ABV and attenuation, progress to your target, out-of-range temperatures, and “stable for two days: ready to package”.'
		},
		{
			title: 'An honest history',
			body: 'Every batch keeps its timeline: when it started, where it was racked, when it was packaged, and why the one that failed was dumped.'
		}
	];
</script>

<svelte:head>
	<title>Fermentry · a fermentation log for homebrewers and picklers</title>
</svelte:head>

<section class="grid items-center gap-10 py-6 sm:py-12 lg:grid-cols-[1.1fr_1fr]">
	<div>
		<p class="eyebrow text-amber">Beer · wine · cider · mead · kombucha · kimchi · kraut</p>
		<h1 class="mt-3 text-4xl leading-tight font-bold sm:text-5xl">
			Know what every batch needs today.
		</h1>
		<p class="mt-4 max-w-xl text-lg text-muted">
			Fermentry is a fermentation log for homebrewers and picklers. Book batches into free vessels,
			follow a step schedule that moves with the batch, and log the readings that say when it’s
			ready.
		</p>
		<div class="mt-6 flex flex-wrap gap-3">
			<a class="btn btn-primary" href="/register">Create a free account</a>
			<a class="btn btn-secondary" href="/login">Try the demo</a>
		</div>
		<p class="mt-3 text-sm text-muted">
			Demo sign-in: <span class="num">demo@fermentry.app</span> /
			<span class="num">fermentry-demo</span>
		</p>
	</div>
	<div class="panel relative overflow-hidden p-6">
		<div class="flex items-center gap-3">
			<Logo size={40} />
			<div>
				<p class="font-display text-lg font-bold">IPA #4</p>
				<p class="text-sm text-muted">Fermzilla 27 L · day 9 of 21</p>
			</div>
		</div>
		<dl class="mt-5 grid grid-cols-3 gap-3 text-center">
			<div class="rounded-xl bg-paper p-3">
				<dt class="text-xs text-muted">OG</dt>
				<dd class="num text-lg font-semibold">1.063</dd>
			</div>
			<div class="rounded-xl bg-paper p-3">
				<dt class="text-xs text-muted">Now</dt>
				<dd class="num text-lg font-semibold">1.013</dd>
			</div>
			<div class="rounded-xl bg-paper p-3">
				<dt class="text-xs text-muted">ABV so far</dt>
				<dd class="num text-lg font-semibold">6.6%</dd>
			</div>
		</dl>
		<div class="mt-5 h-2 overflow-hidden rounded-full bg-line/70">
			<div class="h-full w-[96%] rounded-full bg-amber"></div>
		</div>
		<ul class="mt-5 space-y-2 text-sm">
			<li class="flex justify-between">
				<span>Second dry hop · 50 g Simcoe</span><span class="font-semibold text-amber">
					tomorrow
				</span>
			</li>
			<li class="flex justify-between">
				<span>Start daily gravity readings</span><span class="text-muted">in 5 days</span>
			</li>
		</ul>
	</div>
</section>

<section class="grid gap-4 py-8 sm:grid-cols-2">
	{#each features as f (f.title)}
		<article class="panel p-5">
			<h2 class="text-lg font-bold">{f.title}</h2>
			<p class="mt-2 text-sm text-muted">{f.body}</p>
		</article>
	{/each}
</section>
