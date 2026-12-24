<script lang="ts">
	import { enhancedWithPending } from '#lib/enhance.ts';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	const errors: Record<string, string> = $derived(form?.errors ?? {});
	const values = $derived((form?.values ?? {}) as Record<string, string>);
	let busy = $state(false);
	let timeZone = $state('');
	$effect(() => {
		timeZone ||= Intl.DateTimeFormat().resolvedOptions().timeZone;
	});
</script>

<svelte:head><title>Create an account · Fermentry</title></svelte:head>

<div class="mx-auto max-w-sm py-6">
	<h1 class="text-3xl font-bold">Start your fermentation log</h1>
	<p class="mt-1 text-muted">Free, private, and yours to export through the API.</p>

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
			<label class="label" for="displayName">Your name</label>
			<input
				class="input"
				id="displayName"
				name="displayName"
				autocomplete="name"
				required
				value={values.displayName ?? ''}
				aria-invalid={errors.displayName ? 'true' : undefined}
			/>
			{#if errors.displayName}<p class="field-error">{errors.displayName}</p>{/if}
		</div>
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
				autocomplete="new-password"
				required
				minlength="10"
				aria-describedby="password-hint"
				aria-invalid={errors.password ? 'true' : undefined}
			/>
			<p class="hint" id="password-hint">At least 10 characters.</p>
			{#if errors.password}<p class="field-error">{errors.password}</p>{/if}
		</div>
		<input type="hidden" name="timeZone" value={values.timeZone ?? timeZone} />
		{#if errors.timeZone}<p class="field-error">{errors.timeZone}</p>{/if}
		<button class="btn btn-primary w-full" type="submit" disabled={busy}>
			{busy ? 'Creating…' : 'Create account'}
		</button>
	</form>
	<p class="mt-4 text-center text-sm text-muted">
		Already have one? <a class="link" href="/login{page.url.search}">Sign in</a>
	</p>
</div>
