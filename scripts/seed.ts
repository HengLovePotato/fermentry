/**
 * Resets the demo accounts with realistic sample data (other accounts are left alone):
 *   npm run db:seed
 */
import { closeDb } from '#lib/server/db/index.ts';
import { DEMO_PASSWORD, DEMO_USERS, seedDemo } from '#lib/server/db/seed.ts';

if (!process.env.DATABASE_URL) {
	console.error('DATABASE_URL is not set (copy .env.example to .env, or export it).');
	process.exit(1);
}

try {
	const result = await seedDemo();
	console.log(
		`Seeded ${result.users} demo accounts with ${result.batches} batches and ${result.readings} readings.`
	);
	for (const u of DEMO_USERS) console.log(`  ${u.email} / ${DEMO_PASSWORD}  (${u.displayName})`);
} catch (error) {
	console.error('Seeding failed:', error);
	process.exitCode = 1;
} finally {
	await closeDb();
}
