<script lang="ts">
	import { enhanced } from '#lib/enhance.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const which = $derived((form as { form?: string } | null)?.form);
	const errorsFor = (name: string): Record<string, string> =>
		which === name ? ((form as { errors?: Record<string, string> })?.errors ?? {}) : {};
	const messageFor = (name: string) =>
		which === name ? (form as { message?: string })?.message : undefined;
	const savedFor = (name: string) => which === name && (form as { saved?: boolean })?.saved;
	let confirmDelete = $state(false);
</script>

<svelte:head><title>Settings · Fermentry</title></svelte:head>

<h1 class="text-3xl font-bold">Settings</h1>

<div class="mt-6 grid gap-6 lg:grid-cols-2">
	<form
		method="POST"
		action="?/profile"
		class="panel space-y-4 p-6"
		novalidate
		{@attach enhanced()}
	>
		<h2 class="text-xl font-bold">Profile</h2>
		{#if savedFor('profile')}<p class="text-sm font-medium text-ok" role="status">Saved.</p>{/if}
		<div>
			<label class="label" for="displayName">Name</label>
			<input
				class="input"
				id="displayName"
				name="displayName"
				value={data.user?.displayName}
				aria-invalid={errorsFor('profile').displayName ? 'true' : undefined}
			/>
			{#if errorsFor('profile').displayName}<p class="field-error">
					{errorsFor('profile').displayName}
				</p>{/if}
		</div>
		<div>
			<label class="label" for="timeZone">Time zone</label>
			<select class="input" id="timeZone" name="timeZone" value={data.user?.timeZone}>
				{#each data.timeZones as tz (tz)}<option value={tz}>
						{tz.replaceAll('_', ' ')}
					</option>{/each}
			</select>
			<p class="hint">“Today”, task due dates and reading times use this zone.</p>
		</div>
		<button class="btn btn-primary" type="submit">Save profile</button>
	</form>

	<form
		method="POST"
		action="?/password"
		class="panel space-y-4 p-6"
		novalidate
		{@attach enhanced()}
	>
		<h2 class="text-xl font-bold">Password</h2>
		{#if savedFor('password')}<p class="text-sm font-medium text-ok" role="status">
				Password changed. Other devices were signed out.
			</p>{/if}
		<div>
			<label class="label" for="currentPassword">Current password</label>
			<input
				class="input"
				id="currentPassword"
				name="currentPassword"
				type="password"
				autocomplete="current-password"
				aria-invalid={errorsFor('password').currentPassword ? 'true' : undefined}
			/>
			{#if errorsFor('password').currentPassword}<p class="field-error">
					{errorsFor('password').currentPassword}
				</p>{/if}
		</div>
		<div>
			<label class="label" for="newPassword">New password</label>
			<input
				class="input"
				id="newPassword"
				name="newPassword"
				type="password"
				autocomplete="new-password"
				aria-invalid={errorsFor('password').newPassword ? 'true' : undefined}
			/>
			{#if errorsFor('password').newPassword}<p class="field-error">
					{errorsFor('password').newPassword}
				</p>{/if}
		</div>
		<button class="btn btn-primary" type="submit">Change password</button>
	</form>

	<section class="panel space-y-3 border-danger/30 p-6 lg:col-span-2">
		<h2 class="text-xl font-bold text-danger">Delete account</h2>
		<p class="text-sm text-muted">
			Deletes your account with every vessel, recipe, batch and reading. This can’t be undone.
		</p>
		{#if !confirmDelete}
			<button class="btn btn-danger" type="button" onclick={() => (confirmDelete = true)}>
				Delete my account…
			</button>
		{:else}
			<form
				method="POST"
				action="?/delete"
				class="flex flex-wrap items-end gap-3"
				{@attach enhanced()}
			>
				<div>
					<label class="label" for="delete-password">Confirm with your password</label>
					<input
						class="input"
						id="delete-password"
						name="password"
						type="password"
						autocomplete="current-password"
					/>
				</div>
				<button class="btn btn-danger" type="submit">Delete everything</button>
				<button class="btn btn-ghost" type="button" onclick={() => (confirmDelete = false)}>
					Cancel
				</button>
				{#if messageFor('delete')}<p class="field-error w-full">{messageFor('delete')}</p>{/if}
			</form>
		{/if}
	</section>
</div>
