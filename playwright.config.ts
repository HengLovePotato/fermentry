import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the production build (`npm run build` first) and a seeded database.
 * CHROME_PATH lets you use an installed Chrome instead of Playwright's own Chromium.
 */
const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: false,
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL, trace: 'retain-on-failure', launchOptions },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
		{ name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } }
	],
	webServer: {
		command: 'node build',
		url: `${baseURL}/api/v1/health`,
		reuseExistingServer: !process.env.CI,
		env: {
			PORT: String(port),
			ORIGIN: baseURL,
			DATABASE_URL:
				process.env.DATABASE_URL ?? 'postgres://fermentry:fermentry@localhost:5432/fermentry',
			AUTH_RATE_LIMIT: '1000'
		}
	}
});
