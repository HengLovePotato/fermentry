import { agenda, anchorDay, bucketFor, dayNumber, dueOn, offsetFor } from '#lib/domain/schedule.ts';

const planned = { plannedStart: '2026-12-20', startedOn: null };
const started = { plannedStart: '2026-12-20', startedOn: '2026-12-18' };

describe('step schedule', () => {
	it('counts from the real start once there is one', () => {
		expect(anchorDay(planned)).toBe('2026-12-20');
		expect(anchorDay(started)).toBe('2026-12-18');
		expect(dueOn(started, 3)).toBe('2026-12-21');
		expect(offsetFor(started, '2026-12-25')).toBe(7);
	});

	it('numbers batch days from zero', () => {
		expect(dayNumber('2026-12-18', '2026-12-18')).toBe(0);
		expect(dayNumber('2026-12-18', '2026-12-25')).toBe(7);
		expect(dayNumber(null, '2026-12-25')).toBeNull();
	});

	it('buckets due dates around today', () => {
		expect(bucketFor('2026-12-24', '2026-12-25')).toBe('overdue');
		expect(bucketFor('2026-12-25', '2026-12-25')).toBe('today');
		expect(bucketFor('2027-01-01', '2026-12-25')).toBe('upcoming');
		expect(bucketFor('2027-01-02', '2026-12-25')).toBe('later');
	});

	it('builds an agenda of open tasks in due order', () => {
		const tasks = [
			{ id: 't3', dayOffset: 14, doneAt: null },
			{ id: 't1', dayOffset: 0, doneAt: new Date() },
			{ id: 't2', dayOffset: 3, doneAt: null },
			{ id: 't4', dayOffset: 7, doneAt: null }
		];
		const items = agenda(started, tasks, '2026-12-25');
		expect(items.map((i) => [i.task.id, i.due, i.bucket, i.daysLate])).toEqual([
			['t2', '2026-12-21', 'overdue', 4],
			['t4', '2026-12-25', 'today', 0],
			['t3', '2027-01-01', 'upcoming', 0]
		]);
	});
});
