import {
	abv,
	apparentAttenuation,
	dropPerDay,
	isGravityStable,
	points,
	progress,
	type ProgressInput,
	type Reading
} from '#lib/domain/readings.ts';

const r = (takenAt: string, gravity: number | null, extra: Partial<Reading> = {}): Reading => ({
	takenAt,
	gravity,
	ph: null,
	temperatureC: null,
	...extra
});

const beer: Omit<ProgressInput, 'readings'> = {
	og: null,
	targetFg: 1.012,
	targetPh: null,
	tempMinC: 17,
	tempMaxC: 21,
	tracksGravity: true,
	tracksPh: false
};

describe('fermentation maths', () => {
	it('computes ABV, attenuation and points', () => {
		expect(abv(1.05, 1.01)).toBe(5.3);
		expect(abv(1.09, 0.998)).toBe(12.1);
		expect(abv(1.01, 1.02)).toBe(0);
		expect(apparentAttenuation(1.05, 1.01)).toBe(80);
		expect(apparentAttenuation(1.0, 1.0)).toBeNull();
		expect(points(1.052)).toBe(52);
	});

	it('calls gravity stable only after three close readings over two days', () => {
		const steady = [
			r('2026-12-10T08:00:00Z', 1.013),
			r('2026-12-11T08:00:00Z', 1.012),
			r('2026-12-12T08:00:00Z', 1.012)
		];
		expect(isGravityStable(steady)).toBe(true);
		expect(isGravityStable(steady.slice(1))).toBe(false);
		const tooQuick = steady.map((x, i) => ({ ...x, takenAt: `2026-12-10T0${i}:00:00Z` }));
		expect(isGravityStable(tooQuick)).toBe(false);
		const moving = [...steady.slice(0, 2), r('2026-12-12T08:00:00Z', 1.01)];
		expect(isGravityStable(moving)).toBe(false);
	});

	it('ignores readings without gravity and sorts by time', () => {
		const mixed = [
			r('2026-12-12T08:00:00Z', 1.012),
			r('2026-12-10T08:00:00Z', 1.012),
			r('2026-12-11T09:00:00Z', null, { ph: 4.1 }),
			r('2026-12-11T08:00:00Z', 1.012)
		];
		expect(isGravityStable(mixed)).toBe(true);
	});

	it('measures the daily drop against a reading at least a day older', () => {
		const rs = [
			r('2026-12-01T08:00:00Z', 1.052),
			r('2026-12-03T08:00:00Z', 1.032),
			r('2026-12-03T20:00:00Z', 1.03)
		];
		expect(dropPerDay(rs)).toBeCloseTo(8.8, 1);
		expect(dropPerDay(rs.slice(1))).toBeNull();
		expect(dropPerDay([])).toBeNull();
	});

	it('reports progress, an estimate and temperature alerts while fermenting', () => {
		const p = progress({
			...beer,
			readings: [
				r('2026-12-01T08:00:00Z', 1.052, { temperatureC: 19 }),
				r('2026-12-03T08:00:00Z', 1.032, { temperatureC: 23 })
			]
		});
		expect(p).toMatchObject({
			og: 1.052,
			currentGravity: 1.032,
			abv: 2.6,
			gravityProgress: 50,
			dropPerDay: 10,
			daysToTarget: 2,
			stable: false,
			temperatureAlerts: 1,
			latestTemperatureC: 23,
			readiness: 'fermenting'
		});
	});

	it('prefers an entered OG over the first reading', () => {
		const p = progress({ ...beer, og: 1.06, readings: [r('2026-12-03T08:00:00Z', 1.03)] });
		expect(p.og).toBe(1.06);
		expect(p.abv).toBe(3.9);
	});

	it('says when it is slowing, at target, stable, or stuck', () => {
		const slowing = progress({
			...beer,
			readings: [r('2026-12-01T08:00:00Z', 1.02), r('2026-12-03T08:00:00Z', 1.019)]
		});
		expect(slowing.readiness).toBe('slowing');
		const atTarget = progress({
			...beer,
			readings: [r('2026-12-01T08:00:00Z', 1.05), r('2026-12-08T08:00:00Z', 1.013)]
		});
		expect(atTarget.readiness).toBe('at_target');
		expect(atTarget.daysToTarget).toBeNull();
		const steady = [
			r('2026-12-08T08:00:00Z', 1.05),
			r('2026-12-10T08:00:00Z', 1.012),
			r('2026-12-11T08:00:00Z', 1.012),
			r('2026-12-12T08:00:00Z', 1.012)
		];
		expect(progress({ ...beer, readings: steady })).toMatchObject({
			readiness: 'stable',
			stable: true,
			gravityProgress: 100
		});
		const stuck = progress({ ...beer, targetFg: 1.008, readings: steady });
		expect(stuck.readiness).toBe('stable');
		expect(stuck.message).toMatch(/stuck/);
	});

	it('tracks pH for lacto ferments', () => {
		const kraut = { ...beer, targetFg: null, targetPh: 3.6, tracksGravity: false, tracksPh: true };
		expect(progress({ ...kraut, readings: [] }).message).toBe('No pH readings yet.');
		const falling = progress({
			...kraut,
			readings: [r('2026-12-02T08:00:00Z', null, { ph: 4.2 })]
		});
		expect(falling).toMatchObject({ readiness: 'ph_falling', latestPh: 4.2, phReached: false });
		const done = progress({
			...kraut,
			readings: [
				r('2026-12-02T08:00:00Z', null, { ph: 4.2 }),
				r('2026-12-09T08:00:00Z', null, { ph: 3.5 })
			]
		});
		expect(done).toMatchObject({ readiness: 'ph_reached', phReached: true });
		expect(
			progress({ ...kraut, targetPh: null, readings: [r('2026-12-02T08:00:00Z', null, { ph: 4 })] })
				.message
		).toMatch(/Set a target/);
	});

	it('handles a batch with no readings', () => {
		const p = progress({ ...beer, readings: [] });
		expect(p).toMatchObject({
			readiness: 'no_readings',
			og: null,
			abv: null,
			gravityProgress: null
		});
		expect(p.message).toMatch(/original gravity/);
	});
});
