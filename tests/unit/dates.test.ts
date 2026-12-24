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

describe('wall-clock times in a time zone', () => {
	it('converts datetime-local values to instants and back', async () => {
		const { zonedLocalToUtc, utcToZonedLocal, isLocalDateTime } =
			await import('#lib/domain/dates.ts');
		expect(zonedLocalToUtc('2026-12-25T07:30', 'Asia/Kuala_Lumpur').toISOString()).toBe(
			'2026-12-24T23:30:00.000Z'
		);
		expect(zonedLocalToUtc('2026-07-01T12:00', 'Europe/London').toISOString()).toBe(
			'2026-07-01T11:00:00.000Z'
		);
		expect(zonedLocalToUtc('2026-12-01T12:00:30', 'UTC').toISOString()).toBe(
			'2026-12-01T12:00:30.000Z'
		);
		expect(utcToZonedLocal('2026-12-24T23:30:00Z', 'Asia/Kuala_Lumpur')).toBe('2026-12-25T07:30');
		expect(utcToZonedLocal('2026-01-15T17:05:00Z', 'America/New_York')).toBe('2026-01-15T12:05');
		expect(isLocalDateTime('2026-12-25T07:30')).toBe(true);
		expect(isLocalDateTime('2026-02-30T07:30')).toBe(false);
		expect(() => zonedLocalToUtc('nope', 'UTC')).toThrow();
	});

	it('handles the spring-forward gap and the autumn overlap', async () => {
		const { zonedLocalToUtc } = await import('#lib/domain/dates.ts');
		// 02:30 does not exist on 2026-03-08 in New York; it resolves to a real instant beside the gap.
		expect(zonedLocalToUtc('2026-03-08T02:30', 'America/New_York').toISOString()).toBe(
			'2026-03-08T06:30:00.000Z'
		);
		expect(zonedLocalToUtc('2026-11-01T00:30', 'America/New_York').toISOString()).toBe(
			'2026-11-01T04:30:00.000Z'
		);
	});
});
