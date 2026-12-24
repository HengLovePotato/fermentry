import { call, hoursAgo, newBatch, newUser, newVessel, todayUtc, transition } from './helpers.ts';

async function runningBeer(timeZone = 'UTC') {
	const { token } = await newUser({ timeZone });
	const v = await newVessel(token);
	const b = await newBatch(token, v.id, {
		plannedStart: todayUtc(-6),
		targetFg: 1.012,
		tempMinC: 17,
		tempMaxC: 21
	});
	await transition(token, b.id, { to: 'fermenting', on: todayUtc(-6) });
	return { token, batchId: b.id as string };
}

describe('readings API', () => {
	it('logs readings and computes ABV, progress and readiness', async () => {
		const { token, batchId } = await runningBeer();
		const og = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { takenAt: hoursAgo(24 * 6), gravity: '1.052', temperatureC: 19, note: 'Brew day' }
		});
		expect(og.status).toBe(201);
		expect(og.body).toMatchObject({ gravity: 1.052, temperatureC: 19, ph: null, note: 'Brew day' });
		for (const [h, g, t] of [
			[24 * 4, 1.03, 22],
			[24 * 2, 1.014, 19],
			[24, 1.012, 18],
			[1, 1.012, 18]
		] as const) {
			const res = await call('POST', `/batches/${batchId}/readings`, {
				token,
				body: { takenAt: hoursAgo(h), gravity: g, temperatureC: t }
			});
			expect(res.status).toBe(201);
		}
		const detail = await call('GET', `/batches/${batchId}`, { token });
		expect(detail.body.progress).toMatchObject({
			og: 1.052,
			currentGravity: 1.012,
			abv: 5.3,
			attenuation: 76.9,
			gravityProgress: 100,
			stable: false,
			readiness: 'at_target',
			temperatureAlerts: 1
		});
		expect(detail.body.warnings).toContain('1 reading was outside 17–21 °C.');

		await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { takenAt: hoursAgo(0.1), gravity: 1.012 }
		});
		// Last three: 24h ago, 1h ago, now — spread 0 but only ~24h apart: not yet stable.
		expect((await call('GET', `/batches/${batchId}`, { token })).body.progress.stable).toBe(false);

		const list = await call('GET', `/batches/${batchId}/readings`, { token });
		expect(list.body.map((r: any) => r.gravity)).toEqual([1.052, 1.03, 1.014, 1.012, 1.012, 1.012]);
	});

	it('detects stable gravity over two days', async () => {
		const { token, batchId } = await runningBeer();
		for (const [h, g] of [
			[24 * 6, 1.05],
			[72, 1.012],
			[48, 1.011],
			[1, 1.011]
		] as const) {
			await call('POST', `/batches/${batchId}/readings`, {
				token,
				body: { takenAt: hoursAgo(h), gravity: g }
			});
		}
		const detail = await call('GET', `/batches/${batchId}`, { token });
		expect(detail.body.progress).toMatchObject({ stable: true, readiness: 'stable' });
		expect(detail.body.progress.message).toMatch(/ready to package/);
	});

	it('reads wall-clock times in the brewer’s time zone', async () => {
		const { token, batchId } = await runningBeer('Asia/Kuala_Lumpur');
		const local = new Date(Date.now() + 8 * 3_600_000 - 3_600_000).toISOString().slice(0, 16);
		const res = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { takenAt: local, ph: 4.4 }
		});
		expect(res.status).toBe(201);
		const diffMinutes = (Date.now() - Date.parse(res.body.takenAt)) / 60_000;
		expect(diffMinutes).toBeGreaterThan(55);
		expect(diffMinutes).toBeLessThan(65);
	});

	it('validates readings', async () => {
		const { token, batchId } = await runningBeer();
		const empty = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { note: 'hm' }
		});
		expect(empty.status).toBe(422);
		expect(empty.body.error.fields.gravity).toMatch(/at least one/);
		const bad = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { gravity: 1.5, ph: 15, temperatureC: 200, takenAt: 'yesterday' }
		});
		expect(Object.keys(bad.body.error.fields).sort()).toEqual([
			'gravity',
			'ph',
			'takenAt',
			'temperatureC'
		]);
		const precise = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { gravity: 1.0505 }
		});
		expect(precise.body.error.fields.gravity).toMatch(/3 decimal places/);
		const future = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { gravity: 1.05, takenAt: new Date(Date.now() + 3_600_000).toISOString() }
		});
		expect(future.status).toBe(422);
		expect(future.body.error.fields.takenAt).toBe('That time is in the future.');
	});

	it('deletes readings, privately, and closes finished batches', async () => {
		const { token, batchId } = await runningBeer();
		const r = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { gravity: 1.05 }
		});
		const stranger = await newUser();
		expect((await call('DELETE', `/readings/${r.body.id}`, { token: stranger.token })).status).toBe(
			404
		);
		expect((await call('DELETE', `/readings/${r.body.id}`, { token })).status).toBe(204);
		await call('POST', `/batches/${batchId}/readings`, { token, body: { gravity: 1.01 } });
		await transition(token, batchId, { to: 'dumped', note: 'Infected' });
		const closed = await call('POST', `/batches/${batchId}/readings`, {
			token,
			body: { gravity: 1.01 }
		});
		expect(closed.status).toBe(409);
	});
});

describe('tasks API', () => {
	it('adds tasks by day or date, ticks them off and edits them', async () => {
		const { token, batchId } = await runningBeer();
		const byDay = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'Dry hop', dayOffset: 7 }
		});
		expect(byDay.status).toBe(201);
		expect(byDay.body).toMatchObject({
			title: 'Dry hop',
			dayOffset: 7,
			dueOn: todayUtc(1),
			done: false
		});
		const byDate = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'Cold crash', dueOn: todayUtc(8) }
		});
		expect(byDate.body.dayOffset).toBe(14);

		const done = await call('PATCH', `/tasks/${byDay.body.id}`, { token, body: { done: true } });
		expect(done.body.done).toBe(true);
		expect(done.body.doneAt).not.toBeNull();
		const again = await call('PATCH', `/tasks/${byDay.body.id}`, { token, body: { done: true } });
		expect(again.body.doneAt).toBe(done.body.doneAt);
		const reopened = await call('PATCH', `/tasks/${byDay.body.id}`, {
			token,
			body: { done: false }
		});
		expect(reopened.body.done).toBe(false);
		const moved = await call('PATCH', `/tasks/${byDate.body.id}`, {
			token,
			body: { dueOn: todayUtc(9), title: 'Cold crash to 2 °C' }
		});
		expect(moved.body).toMatchObject({ dayOffset: 15, title: 'Cold crash to 2 °C' });
		expect((await call('DELETE', `/tasks/${byDate.body.id}`, { token })).status).toBe(204);
		expect(
			(await call('PATCH', `/tasks/${byDate.body.id}`, { token, body: { done: true } })).status
		).toBe(404);
	});

	it('validates tasks', async () => {
		const { token, batchId } = await runningBeer();
		const both = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'x', dayOffset: 1, dueOn: todayUtc() }
		});
		expect(both.status).toBe(422);
		const neither = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'x' }
		});
		expect(neither.body.error.fields.dueOn).toBeDefined();
		const far = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'x', dueOn: todayUtc(400) }
		});
		expect(far.body.error.fields.dueOn).toMatch(/days from the start/);
		const stranger = await newUser();
		const t = await call('POST', `/batches/${batchId}/tasks`, {
			token,
			body: { title: 'Mine', dayOffset: 2 }
		});
		expect(
			(await call('PATCH', `/tasks/${t.body.id}`, { token: stranger.token, body: { done: true } }))
				.status
		).toBe(404);
		expect((await call('DELETE', `/tasks/${t.body.id}`, { token: stranger.token })).status).toBe(
			404
		);
	});
});

describe('today API', () => {
	it('gathers the agenda, active batches, upcoming starts and overruns', async () => {
		const { token } = await newUser();
		const v1 = await newVessel(token, { name: 'One' });
		const v2 = await newVessel(token, { name: 'Two' });
		await newVessel(token, { name: 'Three' });
		const late = await newBatch(token, v1.id, {
			name: 'Overrun',
			plannedStart: todayUtc(-20),
			durationDays: 18
		});
		await transition(token, late.id, { to: 'fermenting', on: todayUtc(-20) });
		await call('POST', `/batches/${late.id}/tasks`, {
			token,
			body: { title: 'Overdue job', dueOn: todayUtc(-1) }
		});
		await call('POST', `/batches/${late.id}/tasks`, {
			token,
			body: { title: 'Today job', dueOn: todayUtc() }
		});
		await call('POST', `/batches/${late.id}/tasks`, {
			token,
			body: { title: 'Soon job', dueOn: todayUtc(3) }
		});
		await call('POST', `/batches/${late.id}/tasks`, {
			token,
			body: { title: 'Far job', dueOn: todayUtc(30) }
		});
		await newBatch(token, v2.id, { name: 'Brew day soon', plannedStart: todayUtc(2) });
		// The overrun's booking has ended on paper, so this one can be planned, but it is blocked.
		await newBatch(token, v1.id, {
			name: 'Stuck behind',
			plannedStart: todayUtc(),
			durationDays: 5
		});

		const res = await call('GET', '/today', { token });
		expect(res.status).toBe(200);
		expect(res.body.today).toBe(todayUtc());
		expect(res.body.agenda.overdue.map((e: any) => [e.title, e.daysLate])).toEqual([
			['Overdue job', 1]
		]);
		expect(res.body.agenda.today.map((e: any) => e.title)).toEqual(['Today job']);
		expect(res.body.agenda.upcoming.map((e: any) => e.title)).toEqual(['Soon job']);
		expect(res.body.active).toHaveLength(1);
		expect(res.body.active[0]).toMatchObject({
			name: 'Overrun',
			day: 20,
			daysLeft: -2,
			vesselName: 'One'
		});
		expect(res.body.overruns).toEqual([
			expect.objectContaining({ name: 'Overrun', daysOver: 2, expectedEnd: todayUtc(-2) })
		]);
		expect(res.body.starts.map((s: any) => [s.name, s.daysAway, s.blockedBy])).toEqual([
			['Stuck behind', 0, 'Overrun'],
			['Brew day soon', 2, null]
		]);
		expect(res.body.vessels).toEqual({ total: 3, inUse: 1, free: 2 });
	});
});
