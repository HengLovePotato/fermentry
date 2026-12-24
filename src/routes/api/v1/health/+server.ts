import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';

/** Liveness plus a database round trip; 503 when the database is unreachable. */
export const GET = async () => {
	try {
		await db().execute(sql`select 1`);
		return json({ status: 'ok', database: 'ok' });
	} catch {
		return json({ status: 'degraded', database: 'unreachable' }, { status: 503 });
	}
};
