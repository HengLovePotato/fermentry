<script lang="ts">
	import './layout.css';
	import Logo from '#lib/components/Logo.svelte';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const links = [
		{ href: '/today', label: 'Today', icon: 'M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
		{
			href: '/batches',
			label: 'Batches',
			icon: 'M9 3h6M10 3v5.5L5.5 17a2.5 2.5 0 0 0 2.2 3.5h8.6a2.5 2.5 0 0 0 2.2-3.5L14 8.5V3M7.5 14h9'
		},
		{
			href: '/vessels',
			label: 'Vessels',
			icon: 'M6 4h12M7 4v14a3 3 0 0 0 3 3h4a3 3 0 0 0 3-3V4M7 10h10'
		},
		{ href: '/recipes', label: 'Recipes', icon: 'M5 4h11l3 3v13H5ZM9 10h6M9 14h6M9 18h3' }
	] as const;

	const isActive = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
</script>

<svelte:head>
	<meta
		name="description"
		content="Fermentry — a fermentation log for homebrewers and picklers: book vessels, follow step schedules and track gravity and pH."
	/>
</svelte:head>

<a
	href="#main"
	class="sr-only rounded-md bg-brand px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
>
	Skip to content
</a>

<header class="sticky top-0 z-30 border-b border-line/80 bg-paper/90 backdrop-blur">
	<div class="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
		<a
			href={data.user ? '/today' : '/'}
			class="flex items-center gap-2 font-display text-lg font-bold"
		>
			<Logo size={26} />
			<span>Fermentry</span>
		</a>
		{#if data.user}
			<nav aria-label="Main" class="hidden items-center gap-1 sm:flex">
				{#each links as link (link.href)}
					<a
						href={link.href}
						class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {isActive(link.href)
							? 'bg-brand-soft text-brand'
							: 'text-muted hover:text-ink'}"
						aria-current={isActive(link.href) ? 'page' : undefined}
					>
						{link.label}
					</a>
				{/each}
			</nav>
			<div class="ml-auto flex items-center gap-2">
				<a
					href="/settings"
					class="hidden max-w-40 truncate rounded-lg px-3 py-1.5 text-sm text-muted hover:text-ink sm:block"
					aria-current={isActive('/settings') ? 'page' : undefined}
				>
					{data.user.displayName}
				</a>
				<a href="/settings" class="btn btn-ghost btn-sm sm:hidden" aria-label="Settings">
					Settings
				</a>
				<form method="POST" action="/logout">
					<button class="btn btn-ghost btn-sm" type="submit">Sign out</button>
				</form>
			</div>
		{:else}
			<div class="ml-auto flex items-center gap-2">
				<a href="/login" class="btn btn-ghost btn-sm">Sign in</a>
				<a href="/register" class="btn btn-primary btn-sm">Create account</a>
			</div>
		{/if}
	</div>
</header>

<main id="main" class="mx-auto max-w-5xl px-4 pt-6 pb-28 sm:pt-8 sm:pb-16">
	{@render children()}
</main>

{#if data.user}
	<nav
		aria-label="Main (mobile)"
		class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
	>
		<ul class="mx-auto grid max-w-md grid-cols-4">
			{#each links as link (link.href)}
				<li>
					<a
						href={link.href}
						class="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium {isActive(
							link.href
						)
							? 'text-brand'
							: 'text-muted'}"
						aria-current={isActive(link.href) ? 'page' : undefined}
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d={link.icon} />
						</svg>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}
