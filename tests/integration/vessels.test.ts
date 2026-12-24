import { call, newBatch, newUser, newVessel, todayUtc, transition } from './helpers.ts';

describe('vessels API', () => {
	it('creates, lists, reads, edits and validates vessels', async () => {
		const { token } = await newUser();
		const bad = await call('POST', '/vessels', {
			token,
			body: { name: '', kind: 'barrel', capacityLiters: 0 }
		});
		expect(bad.status).toBe(422);
		expect(Object.keys(bad.body.error.fields).sort()).toEqual(['capacityLiters', 'kind', 'name']);

		const created = await call('POST', '/vessels', {
			token,
			body: { name: 'Big Blue', kind: 'conical', capacityLiters: '30.5', notes: 'Spigot leaks' }
		});
		expect(created.status).toBe(201);
		expect(created.headers.get('location')).toBe(`/api/v1/vessels/${created.body.id}`);
		expect(created.body).toMatchObject({
			name: 'Big Blue',
			kind: 'conical',
			capacityLiters: 30.5,
			archived: false,
			current: null,
			next: null,
			freeFrom: todayUtc()
		});

		const dup = await call('POST', '/vessels', {
			token,
			body: { name: 'big blue', kind: 'bucket', capacityLiters: 10 }
		});
		expect(dup.status).toBe(409);
		expect(dup.body.error.fields.name).toBeDefined();

		const edited = await call('PATCH', `/vessels/${created.body.id}`, {
			token,
			body: { name: 'Big Blue 2', capacityLiters: 32 }
		});
		expect(edited.status).toBe(200);
		expect(edited.body.capacityLiters).toBe(32);

		const list = await call('GET', '/vessels', { token });
		expect(list.body.map((v: any) => v.name)).toEqual(['Big Blue 2']);
	});

	it('shows the current batch, the next booking and free windows', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const running = await newBatch(token, v.id, { name: 'Running', plannedStart: todayUtc(-3) });
		await transition(token, running.id, { to: 'fermenting', on: todayUtc(-3) });
		await newBatch(token, v.id, { name: 'Next up', plannedStart: todayUtc(15), durationDays: 10 });

		const detail = await call('GET', `/vessels/${v.id}`, { token });
		expect(detail.status).toBe(200);
		expect(detail.body.current).toMatchObject({ name: 'Running', status: 'fermenting' });
		expect(detail.body.next).toMatchObject({ name: 'Next up', from: todayUtc(15) });
		expect(detail.body.freeFrom).toBe(todayUtc(11));
		expect(detail.body.freeWindows[0]).toEqual({
			from: todayUtc(11),
			until: todayUtc(15),
			days: 4
		});

		const avail = await call('GET', `/vessels/${v.id}/availability?from=${todayUtc(5)}&days=7`, {
			token
		});
		expect(avail.body).toMatchObject({ free: false, nextFreeStart: todayUtc(25) });
		expect(avail.body.conflicts.map((c: any) => c.name)).toEqual(['Running']);
		const free = await call('GET', `/vessels/${v.id}/availability?from=${todayUtc(11)}&days=4`, {
			token
		});
		expect(free.body.free).toBe(true);
	});

	it('won’t shrink below a planned batch, archive while booked, or delete with history', async () => {
		const { token } = await newUser();
		const v = await newVessel(token, { capacityLiters: 25 });
		const b = await newBatch(token, v.id, { volumeLiters: 20 });
		const shrink = await call('PATCH', `/vessels/${v.id}`, { token, body: { capacityLiters: 15 } });
		expect(shrink.status).toBe(422);
		expect(shrink.body.error.fields.capacityLiters).toMatch(/20 L/);
		const archive = await call('PATCH', `/vessels/${v.id}`, { token, body: { archived: true } });
		expect(archive.status).toBe(409);
		const del = await call('DELETE', `/vessels/${v.id}`, { token });
		expect(del.status).toBe(409);

		await call('DELETE', `/batches/${b.id}`, { token });
		const archived = await call('PATCH', `/vessels/${v.id}`, { token, body: { archived: true } });
		expect(archived.body.archived).toBe(true);
		expect((await call('GET', '/vessels', { token })).body).toHaveLength(0);
		expect((await call('GET', '/vessels?archived=true', { token })).body).toHaveLength(1);
		const restored = await call('PATCH', `/vessels/${v.id}`, { token, body: { archived: false } });
		expect(restored.body.archived).toBe(false);
		expect((await call('DELETE', `/vessels/${v.id}`, { token })).status).toBe(204);
	});

	it('keeps vessels private to their owner', async () => {
		const owner = await newUser();
		const other = await newUser();
		const v = await newVessel(owner.token);
		for (const [method, path] of [
			['GET', `/vessels/${v.id}`],
			['PATCH', `/vessels/${v.id}`],
			['DELETE', `/vessels/${v.id}`],
			['GET', `/vessels/${v.id}/availability`]
		] as const) {
			const res = await call(method, path, {
				token: other.token,
				body: method === 'PATCH' ? { name: 'Mine now' } : undefined
			});
			expect(res.status, `${method} ${path}`).toBe(404);
		}
		expect((await call('GET', '/vessels/not-a-uuid', { token: owner.token })).status).toBe(404);
		expect((await call('GET', '/vessels')).status).toBe(401);
		const sneaky = await call('POST', '/batches', {
			token: other.token,
			body: {
				name: 'Sneaky',
				kind: 'beer',
				vesselId: v.id,
				volumeLiters: 5,
				plannedStart: todayUtc()
			}
		});
		expect(sneaky.status).toBe(422);
		expect(sneaky.body.error.fields.vesselId).toBeDefined();
	});

	it('draws the vessel board', async () => {
		const { token } = await newUser();
		const a = await newVessel(token, { name: 'A crock', kind: 'crock' });
		await newVessel(token, { name: 'B jar', kind: 'jar' });
		await newBatch(token, a.id, { name: 'Kraut', kind: 'vegetables', plannedStart: todayUtc(2) });
		const board = await call('GET', '/board?weeks=4', { token });
		expect(board.status).toBe(200);
		expect(board.body).toMatchObject({ today: todayUtc(), from: todayUtc(-7), to: todayUtc(21) });
		expect(board.body.rows.map((r: any) => [r.vessel.name, r.bars.length])).toEqual([
			['A crock', 1],
			['B jar', 0]
		]);
		expect((await call('GET', '/board?weeks=99', { token })).status).toBe(422);
	});
});
