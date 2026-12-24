import { call, newUser, newVessel, todayUtc } from './helpers.ts';

const ipa = {
	name: 'West Coast IPA',
	kind: 'beer',
	style: 'IPA',
	durationDays: 21,
	targetOg: 1.062,
	targetFg: 1.011,
	tempMinC: 18,
	tempMaxC: 20,
	steps: [
		{ dayOffset: -1, title: 'Make a yeast starter' },
		{ dayOffset: 0, title: 'Brew and pitch' },
		{ dayOffset: 5, title: 'Dry hop', notes: '100 g Citra' },
		{ dayOffset: 18, title: 'Cold crash' }
	]
};

describe('recipes API', () => {
	it('creates a recipe with steps sorted by day', async () => {
		const { token } = await newUser();
		const res = await call('POST', '/recipes', { token, body: ipa });
		expect(res.status).toBe(201);
		expect(res.body).toMatchObject({ name: 'West Coast IPA', stepCount: 4, batchCount: 0 });
		expect(res.body.steps.map((s: any) => [s.dayOffset, s.title])).toEqual([
			[-1, 'Make a yeast starter'],
			[0, 'Brew and pitch'],
			[5, 'Dry hop'],
			[18, 'Cold crash']
		]);
		const list = await call('GET', '/recipes', { token });
		expect(list.body).toHaveLength(1);
		expect(list.body[0].stepCount).toBe(4);
	});

	it('validates fields, step offsets and gravity order', async () => {
		const { token } = await newUser();
		const res = await call('POST', '/recipes', {
			token,
			body: {
				...ipa,
				targetFg: 1.07,
				tempMinC: 22,
				durationDays: 0,
				steps: [{ dayOffset: 400, title: '' }]
			}
		});
		expect(res.status).toBe(422);
		expect(res.body.error.fields).toMatchObject({
			durationDays: expect.any(String),
			'steps.0.dayOffset': expect.any(String),
			'steps.0.title': expect.any(String)
		});
		const order = await call('POST', '/recipes', {
			token,
			body: { ...ipa, targetFg: 1.07, tempMinC: 22 }
		});
		expect(order.body.error.fields).toMatchObject({
			targetFg: 'The final gravity has to be below the original gravity.',
			tempMaxC: 'The highest temperature can’t be below the lowest.'
		});
	});

	it('replaces steps on update, and batches keep their copied tasks', async () => {
		const { token } = await newUser();
		const recipe = (await call('POST', '/recipes', { token, body: ipa })).body;
		const v = await newVessel(token);
		const batch = await call('POST', '/batches', {
			token,
			body: {
				name: 'IPA #1',
				recipeId: recipe.id,
				vesselId: v.id,
				volumeLiters: 19,
				plannedStart: todayUtc(1)
			}
		});
		expect(batch.status).toBe(201);
		expect(batch.body).toMatchObject({
			kind: 'beer',
			targetFg: 1.011,
			tempMinC: 18,
			tempMaxC: 20,
			recipe: { id: recipe.id, name: 'West Coast IPA' },
			booking: { from: todayUtc(1), until: todayUtc(22) }
		});
		expect(batch.body.tasks.map((t: any) => [t.title, t.dueOn])).toEqual([
			['Make a yeast starter', todayUtc(0)],
			['Brew and pitch', todayUtc(1)],
			['Dry hop', todayUtc(6)],
			['Cold crash', todayUtc(19)]
		]);

		const updated = await call('PUT', `/recipes/${recipe.id}`, {
			token,
			body: { ...ipa, name: 'IPA v2', steps: [{ dayOffset: 3, title: 'Taste' }] }
		});
		expect(updated.status).toBe(200);
		expect(updated.body).toMatchObject({ name: 'IPA v2', stepCount: 1, batchCount: 1 });
		const again = await call('GET', `/batches/${batch.body.id}`, { token });
		expect(again.body.tasks).toHaveLength(4);

		expect((await call('DELETE', `/recipes/${recipe.id}`, { token })).status).toBe(204);
		const orphan = await call('GET', `/batches/${batch.body.id}`, { token });
		expect(orphan.body.recipe).toBeNull();
		expect(orphan.body.tasks).toHaveLength(4);
	});

	it('keeps recipes private', async () => {
		const owner = await newUser();
		const other = await newUser();
		const recipe = (await call('POST', '/recipes', { token: owner.token, body: ipa })).body;
		expect((await call('GET', `/recipes/${recipe.id}`, { token: other.token })).status).toBe(404);
		expect(
			(await call('PUT', `/recipes/${recipe.id}`, { token: other.token, body: ipa })).status
		).toBe(404);
		const v = await newVessel(other.token);
		const steal = await call('POST', '/batches', {
			token: other.token,
			body: {
				name: 'Copy',
				recipeId: recipe.id,
				vesselId: v.id,
				volumeLiters: 10,
				plannedStart: todayUtc()
			}
		});
		expect(steal.status).toBe(422);
		expect(steal.body.error.fields.recipeId).toBeDefined();
	});
});
