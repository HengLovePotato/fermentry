/** Constraints that hold even if the services had a bug: checked straight against PostgreSQL. */
import pg from 'pg';
import { newUser, newVessel, todayUtc } from './helpers.ts';

let client: pg.Client;

beforeAll(async () => {
	client = new pg.Client({ connectionString: process.env.DATABASE_URL });
	await client.connect();
});
afterAll(async () => {
	await client.end();
});

async function code(sql: string, params: unknown[] = []) {
	try {
		await client.query(sql, params);
		return 'ok';
	} catch (error) {
		return `${(error as { code: string }).code} ${(error as { constraint?: string }).constraint ?? ''}`.trim();
	}
}

const insertBatch = `INSERT INTO batches (user_id, vessel_id, name, kind, status, volume_liters, planned_start,
  occupied_from, occupied_until, started_on) VALUES ($1, $2, $3, 'beer', $4, 10, $5, $5, $6, $7) RETURNING id`;

describe('database constraints', () => {
	it('excludes overlapping bookings of one vessel, but only while batches hold it', async () => {
		const { user, token } = await newUser();
		const v = await newVessel(token);
		expect(
			await code(insertBatch, [user.id, v.id, 'A', 'planned', todayUtc(), todayUtc(10), null])
		).toBe('ok');
		expect(
			await code(insertBatch, [user.id, v.id, 'B', 'planned', todayUtc(5), todayUtc(12), null])
		).toBe('23P01 batches_vessel_no_overlap');
		expect(
			await code(insertBatch, [user.id, v.id, 'C', 'planned', todayUtc(10), todayUtc(12), null])
		).toBe('ok');
		expect(
			await code(
				`INSERT INTO batches (user_id, vessel_id, name, kind, status, volume_liters, planned_start,
				 occupied_from, occupied_until, started_on, packaged_on) VALUES ($1, $2, 'D', 'beer', 'packaged', 10, $3, $3, $4, $3, $4)`,
				[user.id, v.id, todayUtc(2), todayUtc(8)]
			)
		).toBe('ok');
	});

	it('keeps batches in their owner’s vessels', async () => {
		const a = await newUser();
		const b = await newUser();
		const v = await newVessel(a.token);
		expect(
			await code(insertBatch, [b.user.id, v.id, 'X', 'planned', todayUtc(40), todayUtc(41), null])
		).toBe('23503 batches_vessel_owner_fk');
	});

	it('ties lifecycle dates to the status', async () => {
		const { user, token } = await newUser();
		const v = await newVessel(token);
		expect(
			await code(insertBatch, [user.id, v.id, 'X', 'fermenting', todayUtc(), todayUtc(3), null])
		).toBe('23514 batches_started_when_running');
		expect(
			await code(insertBatch, [user.id, v.id, 'X', 'planned', todayUtc(), todayUtc(3), todayUtc()])
		).toBe('23514 batches_started_when_running');
		expect(
			await code(insertBatch, [
				user.id,
				v.id,
				'X',
				'completed',
				todayUtc(),
				todayUtc(3),
				todayUtc()
			])
		).toMatch(/^23514 batches_(packaged|finished)_dates$/);
		expect(
			await code(insertBatch, [user.id, v.id, 'X', 'planned', todayUtc(5), todayUtc(4), null])
		).toBe('23514 batches_booking_order');
	});

	it('requires a measurement in every reading and sane ranges', async () => {
		const { user, token } = await newUser();
		const v = await newVessel(token);
		const { rows } = await client.query(insertBatch, [
			user.id,
			v.id,
			'R',
			'planned',
			todayUtc(60),
			todayUtc(61),
			null
		]);
		const id = rows[0].id;
		expect(await code(`INSERT INTO readings (batch_id, taken_at) VALUES ($1, now())`, [id])).toBe(
			'23514 readings_has_measurement'
		);
		expect(
			await code(`INSERT INTO readings (batch_id, taken_at, gravity) VALUES ($1, now(), 1.3)`, [id])
		).toBe('23514 readings_gravity_range');
		expect(
			await code(`INSERT INTO readings (batch_id, taken_at, ph) VALUES ($1, now(), 3.4)`, [id])
		).toBe('ok');
	});
});
