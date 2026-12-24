import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import pg from 'pg';

/** Applies ./drizzle migrations to the given database. `reset` drops both schemas first. */
export async function migrateDatabase(
	connectionString: string,
	{ reset = false, migrationsFolder = path.resolve('drizzle') } = {}
): Promise<void> {
	const client = new pg.Client({ connectionString });
	await client.connect();
	try {
		if (reset) {
			await client.query('DROP SCHEMA IF EXISTS public CASCADE');
			await client.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
			await client.query('CREATE SCHEMA public');
		}
		await migrate(drizzle(client), { migrationsFolder });
	} finally {
		await client.end();
	}
}
