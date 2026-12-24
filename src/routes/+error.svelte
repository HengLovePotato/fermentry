<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} · Fermentry</title></svelte:head>

<div class="mx-auto max-w-md py-16 text-center">
	<p class="num text-5xl font-bold text-amber">{page.status}</p>
	<h1 class="mt-3 text-2xl font-bold">
		{page.status === 404 ? 'Nothing fermenting here' : 'Something went wrong'}
	</h1>
	<p class="mt-2 text-muted">{page.error?.message ?? 'Please try again.'}</p>
	<a class="btn btn-primary mt-6" href="/">Back to the start</a>
</div>
