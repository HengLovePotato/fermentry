<script lang="ts">
	import { enhancedWithPending } from '#lib/enhance.ts';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	const errors: Record<string, string> = $derived(form?.errors ?? {});
	const values = $derived((form?.values ?? {}) as Record<string, string>);
	let busy = $state(false);
</script>

<svelte:head><title>Sign in · Fermentry</title></svelte:head>

<div class="mx-auto max-w-sm py-6">
	<h1 class="text-3xl font-bold">Welcome back</h1>
	<p class="mt-1 text-muted">Sign in to see what your batches need today.</p>

	<form
		method="POST"
		class="panel mt-6 space-y-4 p-6"
		novalidate
		{@attach enhancedWithPending((p) => (busy = p))}
	>
		{#if form?.message && !Object.keys(errors).length}
			<p class="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger" role="alert">
				{form.message}
			</p>
		{/if}
		<div>
			<label class="label" for="email">Email</label>
			<input
				class="input"
				id="email"
				name="email"
				type="email"
				autocomplete="email"
				required
				value={values.email ?? ''}
				aria-invalid={errors.email ? 'true' : undefined}
			/>
			{#if errors.email}<p class="field-error">{errors.email}</p>{/if}
		</div>
		<div>
			<label class="label" for="password">Password</label>
			<input
				class="input"
				id="password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
				aria-invalid={errors.password ? 'true' : undefined}
			/>
			{#if errors.password}<p class="field-error">{errors.password}</p>{/if}
		</div>
		<button class="btn btn-primary w-full" type="submit" disabled={busy}>
			{busy ? 'Signing in…' : 'Sign in'}
		</button>
	</form>
	<p class="mt-4 text-center text-sm text-muted">
		New here? <a class="link" href="/register{page.url.search}">Create an account</a>
	</p>
	<p class="mt-2 text-center text-xs text-muted">Demo: demo@fermentry.app / fermentry-demo</p>
</div>
