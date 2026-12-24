import {
	BATCH_STATUSES,
	TRANSITIONS,
	canTransition,
	checkTransition,
	holdsVessel,
	type TransitionContext
} from '#lib/domain/status.ts';

const base: TransitionContext = {
	status: 'fermenting',
	kind: 'beer',
	plannedStart: '2026-12-01',
	startedOn: '2026-12-01',
	packagedOn: null,
	occupiedFrom: '2026-12-01',
	gravityReadings: 2,
	today: '2026-12-20'
};

describe('batch status machine', () => {
	it('defines transitions for every status and finishes in completed or dumped', () => {
		for (const s of BATCH_STATUSES) expect(TRANSITIONS[s]).toBeDefined();
		expect(TRANSITIONS.completed).toEqual([]);
		expect(TRANSITIONS.dumped).toEqual([]);
		expect(canTransition('planned', 'fermenting')).toBe(true);
		expect(canTransition('planned', 'packaged')).toBe(false);
		expect(canTransition('conditioning', 'fermenting')).toBe(false);
		expect(canTransition('packaged', 'dumped')).toBe(false);
	});

	it('knows which statuses hold a vessel', () => {
		expect(BATCH_STATUSES.filter(holdsVessel)).toEqual(['planned', 'fermenting', 'conditioning']);
	});

	it('allows a valid move with no problems', () => {
		expect(checkTransition(base, { to: 'packaged', on: '2026-12-20' })).toEqual([]);
		expect(checkTransition(base, { to: 'conditioning', on: '2026-12-10', vesselId: 'v2' })).toEqual(
			[]
		);
	});

	it('explains illegal moves, including from finished batches', () => {
		const [p] = checkTransition(
			{ ...base, status: 'planned' },
			{ to: 'packaged', on: '2026-12-20' }
		);
		expect(p).toEqual({ field: 'to', message: 'A planned batch can only move to fermenting.' });
		const [done] = checkTransition(
			{ ...base, status: 'completed' },
			{ to: 'dumped', on: '2026-12-20' }
		);
		expect(done!.message).toMatch(/finished/);
	});

	it('rejects future dates and dates before the previous step', () => {
		const future = checkTransition(base, { to: 'packaged', on: '2026-12-21' });
		expect(future).toContainEqual({ field: 'on', message: 'That date is in the future.' });
		const early = checkTransition(base, { to: 'packaged', on: '2026-11-30' });
		expect(early[0]!.field).toBe('on');
		const completeEarly = checkTransition(
			{ ...base, status: 'packaged', packagedOn: '2026-12-15' },
			{ to: 'completed', on: '2026-12-14' }
		);
		expect(completeEarly[0]!.message).toMatch(/2026-12-15/);
	});

	it('lets a planned batch start early, but not in the future', () => {
		const ctx = {
			...base,
			status: 'planned' as const,
			startedOn: null,
			plannedStart: '2026-12-28'
		};
		expect(checkTransition(ctx, { to: 'fermenting', on: '2026-12-18' })).toEqual([]);
		expect(checkTransition(ctx, { to: 'fermenting', on: '2026-12-28' })[0]!.field).toBe('on');
	});

	it('requires a reason to dump', () => {
		expect(checkTransition(base, { to: 'dumped', on: '2026-12-20', note: '  ' })).toContainEqual({
			field: 'note',
			message: 'Say what went wrong, so you can learn from it.'
		});
		expect(checkTransition(base, { to: 'dumped', on: '2026-12-20', note: 'Mould' })).toEqual([]);
	});

	it('only racks into another vessel when conditioning', () => {
		const p = checkTransition(base, { to: 'packaged', on: '2026-12-20', vesselId: 'v2' });
		expect(p[0]!.field).toBe('vesselId');
	});

	it('needs a gravity reading to package a gravity-tracked batch, but not a pH one', () => {
		const beer = checkTransition(
			{ ...base, gravityReadings: 0 },
			{ to: 'packaged', on: '2026-12-20' }
		);
		expect(beer[0]!.message).toMatch(/final gravity/);
		const kraut = checkTransition(
			{ ...base, kind: 'vegetables', gravityReadings: 0 },
			{ to: 'packaged', on: '2026-12-20' }
		);
		expect(kraut).toEqual([]);
	});
});
