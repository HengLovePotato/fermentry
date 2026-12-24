import { test as base, expect, type Page } from '@playwright/test';

/** Fails a test if the page logs an error or warning, or a request fails. */
export const test = base.extend<{ consoleGuard: string[] }>({
	consoleGuard: [
		async ({ page }, use) => {
			const problems: string[] = [];
			page.on('console', (m) => {
				if (m.type() !== 'error' && m.type() !== 'warning') return;
				// A form that fails validation answers 4xx on purpose, and the browser logs that.
				if (/Failed to load resource: .* status of 4\d\d/.test(m.text())) return;
				problems.push(`${m.type()}: ${m.text()}`);
			});
			page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
			page.on('response', (r) => {
				if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`);
			});
			await use(problems);
			expect(problems, problems.join('\n')).toEqual([]);
		},
		{ auto: true }
	]
});
export { expect };

export async function signIn(
	page: Page,
	email = 'demo@fermentry.app',
	password = 'fermentry-demo'
) {
	await page.goto('/login', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL('**/today');
}

export function uniqueEmail() {
	return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;
}
