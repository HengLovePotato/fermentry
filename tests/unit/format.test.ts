import {
	fmtAbv,
	fmtDateTime,
	fmtDay,
	fmtGravity,
	fmtLiters,
	fmtPh,
	fmtTemp,
	plural,
	relativeDay
} from '#lib/format.ts';

describe('format', () => {
	it('formats measurements', () => {
		expect(fmtGravity(1.05)).toBe('1.050');
		expect(fmtGravity(null)).toBe('–');
		expect(fmtPh(3.6)).toBe('3.60');
		expect(fmtTemp(19)).toBe('19 °C');
		expect(fmtTemp(19.25)).toBe('19.3 °C');
		expect(fmtLiters(4.25)).toBe('4.3 L');
		expect(fmtLiters(23)).toBe('23 L');
		expect(fmtAbv(5.25)).toBe('5.3%');
		expect(fmtAbv(undefined)).toBe('–');
	});

	it('formats days, relative days and times', () => {
		expect(fmtDay('2026-12-25')).toBe('Fri 25 Dec');
		expect(fmtDay('2027-01-08', '2026')).toBe('Fri 8 Jan 2027');
		expect(fmtDay(null)).toBe('–');
		expect(relativeDay('2026-12-25', '2026-12-25')).toBe('today');
		expect(relativeDay('2026-12-26', '2026-12-25')).toBe('tomorrow');
		expect(relativeDay('2026-12-24', '2026-12-25')).toBe('yesterday');
		expect(relativeDay('2026-12-29', '2026-12-25')).toBe('in 4 days');
		expect(relativeDay('2026-12-20', '2026-12-25')).toBe('5 days ago');
		expect(fmtDateTime('2026-12-24T23:30:00Z', 'Asia/Kuala_Lumpur')).toBe('25 Dec, 07:30');
		expect(plural(1, 'day')).toBe('1 day');
		expect(plural(3, 'batch', 'batches')).toBe('3 batches');
	});
});
