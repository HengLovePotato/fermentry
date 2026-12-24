import {
	effectiveBookings,
	checkCapacity,
	conflictMessage,
	findConflicts,
	freeWindows,
	nextFreeStart,
	overlaps,
	type Booking
} from '#lib/domain/vessels.ts';

const bookings: Booking[] = [
	{ batchId: 'a', vesselId: 'v1', from: '2026-12-01', until: '2026-12-15', batchName: 'Pale ale' },
	{ batchId: 'b', vesselId: 'v1', from: '2026-12-20', until: '2027-01-03', batchName: 'Stout' },
	{ batchId: 'c', vesselId: 'v2', from: '2026-12-05', until: '2026-12-25' }
];

describe('vessel bookings', () => {
	it('treats bookings as half-open ranges', () => {
		expect(
			overlaps(
				{ from: '2026-12-01', until: '2026-12-10' },
				{ from: '2026-12-10', until: '2026-12-12' }
			)
		).toBe(false);
		expect(
			overlaps(
				{ from: '2026-12-01', until: '2026-12-11' },
				{ from: '2026-12-10', until: '2026-12-12' }
			)
		).toBe(true);
		expect(
			overlaps(
				{ from: '2026-12-05', until: '2026-12-06' },
				{ from: '2026-12-01', until: '2026-12-30' }
			)
		).toBe(true);
	});

	it('finds conflicts on the same vessel only, ignoring the batch itself', () => {
		const candidate = { batchId: 'new', vesselId: 'v1', from: '2026-12-10', until: '2026-12-22' };
		expect(findConflicts(candidate, bookings).map((b) => b.batchId)).toEqual(['a', 'b']);
		expect(findConflicts({ ...candidate, vesselId: 'v3' }, bookings)).toEqual([]);
		expect(findConflicts({ ...candidate, batchId: 'a', until: '2026-12-18' }, bookings)).toEqual(
			[]
		);
	});

	it('suggests the next start that fits the whole duration', () => {
		expect(nextFreeStart('v1', bookings, '2026-11-20', 7)).toBe('2026-11-20');
		expect(nextFreeStart('v1', bookings, '2026-11-28', 7)).toBe('2027-01-03');
		expect(nextFreeStart('v1', bookings, '2026-12-14', 5)).toBe('2026-12-15');
		expect(nextFreeStart('v1', bookings, '2026-12-14', 6)).toBe('2027-01-03');
		expect(nextFreeStart('v1', bookings, '2026-12-02', 10, 'a')).toBe('2026-12-02');
		expect(nextFreeStart('v9', bookings, '2026-12-02', 10)).toBe('2026-12-02');
	});

	it('lists free windows for the vessel board', () => {
		expect(freeWindows('v1', bookings, '2026-11-25', '2027-01-10')).toEqual([
			{ from: '2026-11-25', until: '2026-12-01', days: 6 },
			{ from: '2026-12-15', until: '2026-12-20', days: 5 },
			{ from: '2027-01-03', until: null, days: null }
		]);
		expect(freeWindows('v2', bookings, '2026-12-10', '2026-12-20')).toEqual([]);
	});

	it('blocks over-filling and warns about headspace by kind', () => {
		expect(checkCapacity(25, 23, 'beer')).toMatchObject({
			ok: false,
			message: '25 L won’t fit in a 23 L vessel.'
		});
		const tight = checkCapacity(21, 23, 'beer');
		expect(tight.ok).toBe(true);
		expect(tight.ok && tight.warning).toMatch(/91%.*15% headspace/);
		expect(checkCapacity(20, 23, 'wine')).toMatchObject({ ok: true, warning: null });
		expect(checkCapacity(19, 25, 'beer')).toMatchObject({ ok: true, warning: null });
	});

	it('writes a conflict message with the suggestion', () => {
		expect(conflictMessage([bookings[0]!], '2026-12-15')).toBe(
			'This vessel is booked by “Pale ale” (2026-12-01 → 2026-12-15). It is next free for that long from 2026-12-15.'
		);
		expect(conflictMessage([bookings[2]!], '2026-12-25')).toMatch(/another batch/);
	});

	it('keeps an overrunning batch in its vessel until tomorrow', () => {
		const rows: Booking[] = [
			{
				batchId: 'late',
				vesselId: 'v1',
				from: '2026-12-01',
				until: '2026-12-20',
				status: 'fermenting',
				batchName: 'Melomel'
			},
			{
				batchId: 'plan',
				vesselId: 'v1',
				from: '2026-12-01',
				until: '2026-12-20',
				status: 'planned'
			},
			{
				batchId: 'ok',
				vesselId: 'v2',
				from: '2026-12-20',
				until: '2026-12-30',
				status: 'conditioning'
			}
		];
		const eff = effectiveBookings(rows, '2026-12-25');
		expect(eff[0]).toMatchObject({ until: '2026-12-26', overrun: true });
		expect(eff[1]).toEqual(rows[1]);
		expect(eff[2]).toEqual(rows[2]);
		expect(nextFreeStart('v1', eff.slice(0, 1), '2026-12-25', 3)).toBe('2026-12-26');
		expect(conflictMessage([eff[0]!], '2026-12-26')).toMatch(/still in this vessel/);
	});
});
