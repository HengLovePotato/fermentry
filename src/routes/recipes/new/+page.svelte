<script lang="ts">
	import RecipeForm from '#lib/components/RecipeForm.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	const errors: Record<string, string> = $derived(form?.errors ?? {});
	const initial = $derived(form?.values ?? { steps: [{ dayOffset: 0, title: 'Start the batch' }] });
</script>

<svelte:head><title>New recipe · Fermentry</title></svelte:head>

<a class="link text-sm" href="/recipes">← Recipes</a>
<h1 class="mt-2 text-3xl font-bold">New recipe</h1>
<div class="mt-6">
	{#key form}
		<RecipeForm {initial} {errors} message={form?.message ?? null} submitLabel="Create recipe" />
	{/key}
</div>
