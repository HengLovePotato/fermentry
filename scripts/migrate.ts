/**
 * Applies the SQL migrations in ./drizzle to DATABASE_URL.
 *   npm run db:migrate            apply pending migrations
 *   npm run db:migrate -- --reset drop everything first (development only)
 */
import { migrateDatabase } from '#lib/server/db/migrate.ts';

const reset = process.argv.includes('--reset');
const url = process.env.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL is not set (copy .env.example to .env, or export it).');
	process.exit(1);
}

try {
	await migrateDatabase(url, { reset });
	console.log(`Migrations applied${reset ? ' (after reset)' : ''}.`);
} catch (error) {
	console.error('Migration failed:', error);
	process.exit(1);
}
