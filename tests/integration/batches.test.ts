import { call, hoursAgo, newBatch, newUser, newVessel, todayUtc, transition } from './helpers.ts';

describe('batches API: planning and booking', () => {
	it('plans a batch, books the vessel and records the creation event', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const b = await newBatch(token, v.id, { og: 1.05, targetFg: 1.01, notes: 'First try' });
		expect(b).toMatchObject({
			status: 'planned',
			kind: 'beer',
			volumeLiters: 19,
			vessel: { id: v.id, capacityLiters: 23 },
			booking: { from: todayUtc(), until: todayUtc(14) },
			day: null,
			allowedTransitions: ['fermenting'],
			tasks: [],
			readings: [],
			warnings: []
		});
		expect(b.events).toHaveLength(1);
		expect(b.events[0]).toMatchObject({ from: null, to: 'planned' });
		const list = await call('GET', '/batches?view=planned', { token });
		expect(list.body.map((x: any) => x.id)).toEqual([b.id]);
		expect((await call('GET', '/batches', { token })).body).toEqual([]);
		expect((await call('GET', '/batches?view=bogus', { token })).status).toBe(422);
	});

	it('refuses overlapping bookings and suggests the next free start', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		await newBatch(token, v.id, { name: 'Stout', plannedStart: todayUtc(), durationDays: 14 });
		const clash = await call('POST', '/batches', {
			token,
			body: {
				name: 'Porter',
				kind: 'beer',
				vesselId: v.id,
				volumeLiters: 19,
				plannedStart: todayUtc(10),
				durationDays: 7
			}
		});
		expect(clash.status).toBe(409);
		expect(clash.body.error.message).toContain('“Stout”');
		expect(clash.body.error.fields.plannedStart).toContain(todayUtc(14));
		expect(clash.body.error.details).toMatchObject({
			suggestedStart: todayUtc(14),
			conflicts: [{ name: 'Stout', from: todayUtc(), until: todayUtc(14) }]
		});
		// Back to back is fine: the vessel is free again on the day the booking ends.
		const next = await call('POST', '/batches', {
			token,
			body: {
				name: 'Porter',
				kind: 'beer',
				vesselId: v.id,
				volumeLiters: 19,
				plannedStart: todayUtc(14),
				durationDays: 7
			}
		});
		expect(next.status).toBe(201);
	});

	it('lets only one of several simultaneous bookings win', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const attempts = await Promise.all(
			Array.from({ length: 6 }, (_, i) =>
				call('POST', '/batches', {
					token,
					body: {
						name: `Racer ${i}`,
						kind: 'cider',
						vesselId: v.id,
						volumeLiters: 10,
						plannedStart: todayUtc(3),
						durationDays: 10
					}
				})
			)
		);
		const statuses = attempts.map((a) => a.status).sort();
		expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
		for (const a of attempts.filter((x) => x.status === 409)) {
			expect(a.body.error.details.suggestedStart).toBe(todayUtc(13));
		}
	});

	it('checks capacity and warns about headspace', async () => {
		const { token } = await newUser();
		const v = await newVessel(token, { capacityLiters: 20 });
		const tooBig = await call('POST', '/batches', {
			token,
			body: {
				name: 'Big',
				kind: 'beer',
				vesselId: v.id,
				volumeLiters: 25,
				plannedStart: todayUtc()
			}
		});
		expect(tooBig.status).toBe(422);
		expect(tooBig.body.error.fields.volumeLiters).toBe('25 L won’t fit in a 20 L vessel.');
		const tight = await newBatch(token, v.id, { volumeLiters: 19 });
		expect(tight.warnings[0]).toMatch(/95%/);
	});

	it('validates the batch form and needs a kind without a recipe', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const res = await call('POST', '/batches', {
			token,
			body: {
				name: '',
				vesselId: 'nope',
				volumeLiters: -1,
				plannedStart: '2026-02-30',
				og: 1.5,
				targetFg: 'abc'
			}
		});
		expect(res.status).toBe(422);
		expect(Object.keys(res.body.error.fields).sort()).toEqual(
			['name', 'og', 'plannedStart', 'targetFg', 'vesselId', 'volumeLiters'].sort()
		);
		const noKind = await call('POST', '/batches', {
			token,
			body: { name: 'Mystery', vesselId: v.id, volumeLiters: 5, plannedStart: todayUtc() }
		});
		expect(noKind.status).toBe(422);
		expect(noKind.body.error.fields.kind).toBeDefined();
	});

	it('moves a planned batch to another date or vessel, keeping its length', async () => {
		const { token } = await newUser();
		const v1 = await newVessel(token);
		const v2 = await newVessel(token, { capacityLiters: 10 });
		await newBatch(token, v1.id, { name: 'Blocker', plannedStart: todayUtc(20), durationDays: 10 });
		const b = await newBatch(token, v1.id, { plannedStart: todayUtc(), durationDays: 14 });

		const clash = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { plannedStart: todayUtc(10) }
		});
		expect(clash.status).toBe(409);
		expect(clash.body.error.details.suggestedStart).toBe(todayUtc(30));

		const moved = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { plannedStart: todayUtc(2), name: 'Renamed' }
		});
		expect(moved.status).toBe(200);
		expect(moved.body).toMatchObject({
			name: 'Renamed',
			plannedStart: todayUtc(2),
			booking: { from: todayUtc(2), until: todayUtc(16) }
		});

		const tooSmall = await call('PATCH', `/batches/${b.id}`, { token, body: { vesselId: v2.id } });
		expect(tooSmall.status).toBe(422);
		const fits = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { vesselId: v2.id, volumeLiters: 8 }
		});
		expect(fits.status).toBe(200);
		expect(fits.body.vessel.id).toBe(v2.id);

		const badFg = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { og: 1.04, targetFg: 1.05 }
		});
		expect(badFg.status).toBe(422);
	});

	it('extends the booking while running and warns when past the expected end', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const b = await newBatch(token, v.id, { plannedStart: todayUtc(-10), durationDays: 7 });
		expect(b.warnings[0]).toMatch(/was due to start/);
		const started = await transition(token, b.id, { to: 'fermenting', on: todayUtc(-10) });
		expect(started.body.day).toBe(10);
		expect(started.body.warnings.join(' ')).toMatch(/Past its expected end/);

		await newBatch(token, v.id, { name: 'Queued', plannedStart: todayUtc(4), durationDays: 5 });
		const tooFar = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { expectedEnd: todayUtc(6) }
		});
		expect(tooFar.status).toBe(409);
		expect(tooFar.body.error.fields.expectedEnd).toMatch(/Queued/);
		const ok = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { expectedEnd: todayUtc(4) }
		});
		expect(ok.status).toBe(200);
		expect(ok.body.booking.until).toBe(todayUtc(4));
		expect(ok.body.warnings).toEqual([]);
		const backwards = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { expectedEnd: todayUtc(-10) }
		});
		expect(backwards.status).toBe(422);
		const move = await call('PATCH', `/batches/${b.id}`, {
			token,
			body: { plannedStart: todayUtc(1) }
		});
		expect(move.status).toBe(409);
	});
});

describe('batches API: lifecycle', () => {
	it('runs a beer from plan to completed with guards at each step', async () => {
		const { token } = await newUser();
		const primary = await newVessel(token, { name: 'Primary' });
		const secondary = await newVessel(token, { name: 'Secondary', kind: 'carboy' });
		const b = await newBatch(token, primary.id, { plannedStart: todayUtc(-12), durationDays: 21 });

		const skip = await transition(token, b.id, { to: 'packaged' });
		expect(skip.status).toBe(409);
		expect(skip.body.error.code).toBe('invalid_transition');

		const future = await transition(token, b.id, { to: 'fermenting', on: todayUtc(1) });
		expect(future.status).toBe(422);
		expect(future.body.error.fields.on).toBe('That date is in the future.');

		const started = await transition(token, b.id, { to: 'fermenting', on: todayUtc(-12) });
		expect(started.status).toBe(200);
		expect(started.body).toMatchObject({
			status: 'fermenting',
			startedOn: todayUtc(-12),
			allowedTransitions: ['conditioning', 'packaged', 'dumped']
		});

		await call('POST', `/batches/${b.id}/readings`, {
			token,
			body: { takenAt: hoursAgo(24 * 12), gravity: 1.052, temperatureC: 19 }
		});
		const noGravity = await transition(
			token,
			(await newBatch(token, secondary.id, { plannedStart: todayUtc(-1), durationDays: 1 })).id,
			{ to: 'fermenting' }
		);
		expect(noGravity.status).toBe(200);
		const guarded = await transition(token, noGravity.body.id, { to: 'packaged' });
		expect(guarded.status).toBe(409);
		expect(guarded.body.error.message).toMatch(/final gravity/);
		await transition(token, noGravity.body.id, { to: 'dumped', note: 'Test batch' });

		const racked = await transition(token, b.id, {
			to: 'conditioning',
			on: todayUtc(-5),
			vesselId: secondary.id,
			note: 'Racked off the yeast'
		});
		expect(racked.status).toBe(200);
		expect(racked.body).toMatchObject({
			status: 'conditioning',
			vessel: { id: secondary.id, name: 'Secondary' },
			booking: { from: todayUtc(-5), until: todayUtc(9) }
		});
		expect(racked.body.events.at(-1)).toMatchObject({
			from: 'fermenting',
			to: 'conditioning',
			fromVessel: 'Primary',
			toVessel: 'Secondary',
			note: 'Racked off the yeast'
		});
		// The primary is free again for new bookings.
		const reuse = await newBatch(token, primary.id, { name: 'Next', plannedStart: todayUtc() });
		expect(reuse.status).toBe('planned');

		const early = await transition(token, b.id, { to: 'packaged', on: todayUtc(-6) });
		expect(early.status).toBe(422);
		const packaged = await transition(token, b.id, { to: 'packaged', on: todayUtc(-1) });
		expect(packaged.body).toMatchObject({
			status: 'packaged',
			packagedOn: todayUtc(-1),
			booking: { from: todayUtc(-5), until: todayUtc(-1) }
		});
		const completed = await transition(token, b.id, { to: 'completed' });
		expect(completed.body).toMatchObject({
			status: 'completed',
			finishedOn: todayUtc(),
			allowedTransitions: [],
			day: 12
		});
		expect(completed.body.events.map((e: any) => e.to)).toEqual([
			'planned',
			'fermenting',
			'conditioning',
			'packaged',
			'completed'
		]);
		const after = await transition(token, b.id, { to: 'dumped', note: 'x' });
		expect(after.status).toBe(409);
		expect(after.body.error.message).toMatch(/finished/);
	});

	it('needs a reason to dump and frees the vessel', async () => {
		const { token } = await newUser();
		const v = await newVessel(token, { kind: 'crock' });
		const b = await newBatch(token, v.id, {
			kind: 'vegetables',
			plannedStart: todayUtc(-3),
			durationDays: 21
		});
		await transition(token, b.id, { to: 'fermenting', on: todayUtc(-3) });
		const noReason = await transition(token, b.id, { to: 'dumped' });
		expect(noReason.status).toBe(422);
		expect(noReason.body.error.fields.note).toBeDefined();
		const dumped = await transition(token, b.id, { to: 'dumped', note: 'Kahm yeast and mould' });
		expect(dumped.body).toMatchObject({ status: 'dumped', finishedOn: todayUtc() });
		expect(dumped.body.booking.until).toBe(todayUtc());
		const reuse = await call('GET', `/vessels/${v.id}/availability?days=30`, { token });
		expect(reuse.body.free).toBe(true);
	});

	it('won’t start into a vessel another batch still holds', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const later = await newBatch(token, v.id, { name: 'Later', plannedStart: todayUtc(20) });
		const now = await newBatch(token, v.id, {
			name: 'Now',
			plannedStart: todayUtc(-2),
			durationDays: 3
		});
		await transition(token, now.id, { to: 'fermenting', on: todayUtc(-2) });
		const early = await transition(token, later.id, { to: 'fermenting', on: todayUtc() });
		expect(early.status).toBe(409);
		expect(early.body.error.fields.on).toMatch(/“Now”/);
	});

	it('treats a running batch past its expected end as still in the vessel', async () => {
		const { token } = await newUser();
		const v = await newVessel(token);
		const late = await newBatch(token, v.id, {
			name: 'Slowpoke',
			plannedStart: todayUtc(-10),
			durationDays: 7
		});
		await transition(token, late.id, { to: 'fermenting', on: todayUtc(-10) });
		const blocked = await call('POST', '/batches', {
			token,
			body: {
				name: 'Eager',
				kind: 'beer',
				vesselId: v.id,
				volumeLiters: 10,
				plannedStart: todayUtc(),
				durationDays: 5
			}
		});
		expect(blocked.status).toBe(409);
		expect(blocked.body.error.message).toMatch(/“Slowpoke” is still in this vessel/);
		expect(blocked.body.error.details).toMatchObject({
			suggestedStart: todayUtc(1),
			conflicts: [{ name: 'Slowpoke', overrun: true }]
		});
		const vessel = await call('GET', `/vessels/${v.id}`, { token });
		expect(vessel.body.current).toMatchObject({
			name: 'Slowpoke',
			overrun: true,
			until: todayUtc(1)
		});
		const board = await call('GET', '/board', { token });
		expect(board.body.rows[0].bars[0]).toMatchObject({ overrun: true, until: todayUtc(1) });
		await call('POST', `/batches/${late.id}/readings`, { token, body: { gravity: 1.012 } });
		expect((await transition(token, late.id, { to: 'packaged', on: todayUtc() })).status).toBe(200);
		expect((await call('GET', `/vessels/${v.id}`, { token })).body.current).toBeNull();
	});

	it('keeps batches private and deletes them with their data', async () => {
		const owner = await newUser();
		const other = await newUser();
		const v = await newVessel(owner.token);
		const b = await newBatch(owner.token, v.id);
		for (const [method, path, body] of [
			['GET', `/batches/${b.id}`, undefined],
			['PATCH', `/batches/${b.id}`, { name: 'x' }],
			['DELETE', `/batches/${b.id}`, undefined],
			['POST', `/batches/${b.id}/transitions`, { to: 'fermenting' }],
			['GET', `/batches/${b.id}/readings`, undefined],
			['POST', `/batches/${b.id}/readings`, { gravity: 1.05 }],
			['POST', `/batches/${b.id}/tasks`, { title: 'x', dayOffset: 1 }]
		] as const) {
			const res = await call(method, path, { token: other.token, body });
			expect(res.status, `${method} ${path}`).toBe(404);
		}
		expect((await call('DELETE', `/batches/${b.id}`, { token: owner.token })).status).toBe(204);
		expect((await call('GET', `/batches/${b.id}`, { token: owner.token })).status).toBe(404);
	});
});
