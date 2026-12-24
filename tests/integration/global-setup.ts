/**
 * Integration tests run against a real PostgreSQL database and a real SvelteKit server:
 * 1. reset and migrate the test database (TEST_DATABASE_URL),
 * 2. start the app with Vite's dev server on a free port, pointing at that database,
 * 3. hand the base URL to the tests through `inject('baseUrl')`.
 */
import { createServer, type ViteDevServer } from 'vite';
import type { TestProject } from 'vitest/node';
import { migrateDatabase } from '../../src/lib/server/db/migrate.ts';

declare module 'vitest' {
	export interface ProvidedContext {
		baseUrl: string;
	}
}

let server: ViteDevServer | undefined;

export default async function setup(project: TestProject) {
	const url =
		process.env.TEST_DATABASE_URL ?? 'postgres://fermentry:fermentry@localhost:5432/fermentry_test';
	process.env.DATABASE_URL = url;
	process.env.AUTH_RATE_LIMIT = '10000';
	process.env.COOKIE_SECURE = 'false';

	await migrateDatabase(url, { reset: true });

	server = await createServer({
		configFile: 'vite.config.ts',
		logLevel: 'silent',
		server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false, watch: null }
	});
	await server.listen();
	const address = server.httpServer?.address();
	if (!address || typeof address === 'string') throw new Error('Test server did not start');
	const baseUrl = `http://127.0.0.1:${address.port}`;

	// Warm up: the first request compiles the server modules.
	await fetch(`${baseUrl}/api/v1/health`);
	project.provide('baseUrl', baseUrl);

	return async () => {
		await server?.close();
	};
}
