import {
	addDays,
	diffDays,
	hoursBetween,
	isIsoDay,
	isValidTimeZone,
	maxDay,
	minDay,
	todayIn,
	weekday
} from '#lib/domain/dates.ts';

describe('dates', () => {
	it('accepts only real calendar days', () => {
		expect(isIsoDay('2026-12-25')).toBe(true);
		expect(isIsoDay('2028-02-29')).toBe(true);
		expect(isIsoDay('2026-02-29')).toBe(false);
		expect(isIsoDay('2026-13-01')).toBe(false);
		expect(isIsoDay('26-12-25')).toBe(false);
		expect(isIsoDay(20261225)).toBe(false);
	});

	it('validates IANA time zones', () => {
		expect(isValidTimeZone('Asia/Kuala_Lumpur')).toBe(true);
		expect(isValidTimeZone('UTC')).toBe(true);
		expect(isValidTimeZone('Mars/Olympus')).toBe(false);
		expect(isValidTimeZone('')).toBe(false);
	});

	it('works out today in the brewer’s time zone', () => {
		const instant = new Date('2026-12-24T20:30:00Z');
		expect(todayIn('UTC', instant)).toBe('2026-12-24');
		expect(todayIn('Asia/Kuala_Lumpur', instant)).toBe('2026-12-25');
		expect(todayIn('America/Los_Angeles', instant)).toBe('2026-12-24');
	});

	it('adds and diffs days across months, years and DST changes', () => {
		expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
		expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
		expect(diffDays('2026-12-25', '2027-01-08')).toBe(14);
		expect(diffDays('2027-01-08', '2026-12-25')).toBe(-14);
	});

	it('compares days, finds weekdays and measures hours', () => {
		expect(minDay('2026-12-01', '2026-11-30')).toBe('2026-11-30');
		expect(maxDay('2026-12-01', '2026-11-30')).toBe('2026-12-01');
		expect(weekday('2026-12-25')).toBe(5);
		expect(hoursBetween('2026-12-01T00:00:00Z', '2026-12-03T06:00:00Z')).toBe(54);
	});
});
