import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export type Database = NodePgDatabase<typeof schema>;
/** A database handle or an open transaction: services accept either. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

let pool: pg.Pool | undefined;
let instance: Database | undefined;

/** Lazily opens one connection pool per process from DATABASE_URL. */
export function db(): Database {
	if (!instance) {
		const connectionString = process.env.DATABASE_URL;
		if (!connectionString) throw new Error('DATABASE_URL is not set');
		pool = new pg.Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
		instance = drizzle(pool, { schema });
	}
	return instance;
}

export async function closeDb(): Promise<void> {
	await pool?.end();
	pool = undefined;
	instance = undefined;
}

export { schema };
