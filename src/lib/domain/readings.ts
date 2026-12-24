/**
 * Fermentation maths from logged readings. Gravity is specific gravity (1.050 = 50 "points").
 *
 * ABV uses the common homebrew approximation ABV = (OG − FG) × 131.25. It is within a few tenths
 * of a percent of lab methods for ordinary beers, ciders and wines, and drifts high for very
 * strong ferments; docs/adr/0004 explains the choice.
 */
import { hoursBetween } from './dates.ts';

export interface Reading {
	takenAt: string | Date;
	gravity: number | null;
	ph: number | null;
	temperatureC: number | null;
}

export const GRAVITY_MIN = 0.98;
export const GRAVITY_MAX = 1.2;
/** How close (in SG) the last readings must stay to count as stable. */
export const STABLE_TOLERANCE = 0.001;
/** How many readings, and over how many hours, "stable" needs. */
export const STABLE_READINGS = 3;
export const STABLE_SPAN_HOURS = 48;
/** Within this of the target FG counts as "at target". */
export const TARGET_TOLERANCE = 0.002;

const round = (n: number, places: number) => {
	const f = 10 ** places;
	return Math.round(n * f) / f;
};

export const points = (sg: number) => round((sg - 1) * 1000, 1);

export function abv(og: number, fg: number): number {
	return Math.max(0, round((og - fg) * 131.25, 1));
}

/** Apparent attenuation in percent: share of the original sugar points that are gone. */
export function apparentAttenuation(og: number, fg: number): number | null {
	if (og <= 1) return null;
	return round(((og - fg) / (og - 1)) * 100, 1);
}

const byTime = (a: Reading, b: Reading) =>
	new Date(a.takenAt).getTime() - new Date(b.takenAt).getTime();

export function gravityReadings(readings: readonly Reading[]) {
	return [...readings]
		.filter((r): r is Reading & { gravity: number } => r.gravity != null)
		.sort(byTime);
}

/**
 * Stable when the last three gravity readings sit within 0.001 of each other and span at least
 * two days: the usual sign that the yeast has finished.
 */
export function isGravityStable(readings: readonly Reading[]): boolean {
	const g = gravityReadings(readings);
	if (g.length < STABLE_READINGS) return false;
	const last = g.slice(-STABLE_READINGS);
	const values = last.map((r) => r.gravity);
	const spread = Math.max(...values) - Math.min(...values);
	const span = hoursBetween(last[0]!.takenAt, last[last.length - 1]!.takenAt);
	return spread <= STABLE_TOLERANCE + 1e-9 && span >= STABLE_SPAN_HOURS;
}

/**
 * Gravity points dropped per day, between the latest reading and the most recent one at least a
 * day older. null when there is no such pair.
 */
export function dropPerDay(readings: readonly Reading[]): number | null {
	const g = gravityReadings(readings);
	const latest = g[g.length - 1];
	if (!latest) return null;
	for (let i = g.length - 2; i >= 0; i--) {
		const hours = hoursBetween(g[i]!.takenAt, latest.takenAt);
		if (hours >= 24) return round(((g[i]!.gravity - latest.gravity) * 1000 * 24) / hours, 2);
	}
	return null;
}

export type Readiness =
	'no_readings' | 'fermenting' | 'slowing' | 'stable' | 'at_target' | 'ph_reached' | 'ph_falling';

export interface BatchProgress {
	og: number | null;
	currentGravity: number | null;
	abv: number | null;
	attenuation: number | null;
	/** 0–100 toward the target FG, when there is one. */
	gravityProgress: number | null;
	dropPerDay: number | null;
	/** Rough days until the target FG at the current pace. An estimate, labelled as such in the UI. */
	daysToTarget: number | null;
	stable: boolean;
	latestPh: number | null;
	phReached: boolean;
	latestTemperatureC: number | null;
	/** Readings outside the batch's temperature range. */
	temperatureAlerts: number;
	readiness: Readiness;
	message: string;
}

export interface ProgressInput {
	readings: readonly Reading[];
	/** Measured OG if the brewer entered one; otherwise the first gravity reading is used. */
	og: number | null;
	targetFg: number | null;
	targetPh: number | null;
	tempMinC: number | null;
	tempMaxC: number | null;
	tracksGravity: boolean;
	tracksPh: boolean;
}

export function progress(input: ProgressInput): BatchProgress {
	const g = gravityReadings(input.readings);
	const og = input.og ?? g[0]?.gravity ?? null;
	const current = g[g.length - 1]?.gravity ?? null;
	const stable = isGravityStable(input.readings);
	const rate = dropPerDay(input.readings);

	const withPh = [...input.readings].filter((r) => r.ph != null).sort(byTime);
	const latestPh = withPh[withPh.length - 1]?.ph ?? null;
	const phReached = input.targetPh != null && latestPh != null && latestPh <= input.targetPh;

	const withTemp = [...input.readings].filter((r) => r.temperatureC != null).sort(byTime);
	const latestTemperatureC = withTemp[withTemp.length - 1]?.temperatureC ?? null;
	const temperatureAlerts = withTemp.filter(
		(r) =>
			(input.tempMinC != null && r.temperatureC! < input.tempMinC) ||
			(input.tempMaxC != null && r.temperatureC! > input.tempMaxC)
	).length;

	let gravityProgress: number | null = null;
	let daysToTarget: number | null = null;
	const atTarget =
		input.targetFg != null && current != null && current <= input.targetFg + TARGET_TOLERANCE;
	if (og != null && current != null && input.targetFg != null && og > input.targetFg) {
		gravityProgress = Math.round(
			Math.min(100, Math.max(0, ((og - current) / (og - input.targetFg)) * 100))
		);
		if (!atTarget && rate != null && rate > 0) {
			daysToTarget = Math.ceil(round(((current - input.targetFg) * 1000) / rate, 6));
		}
	}

	let readiness: Readiness;
	let message: string;
	const gravityMode = input.tracksGravity || (g.length > 0 && !input.tracksPh);
	if (gravityMode && g.length > 0) {
		if (stable && (input.targetFg == null || atTarget)) {
			readiness = 'stable';
			message = 'Gravity has held steady for two days or more: ready to package.';
		} else if (stable) {
			readiness = 'stable';
			message = `Gravity is steady at ${current!.toFixed(3)}, above the ${input.targetFg!.toFixed(3)} target. It may be stuck: warm it up or rouse the yeast.`;
		} else if (atTarget) {
			readiness = 'at_target';
			message = 'At the target gravity. Wait for two more steady readings before packaging.';
		} else if (rate != null && rate < 1) {
			readiness = 'slowing';
			message = 'Fermentation is slowing down. Keep taking readings.';
		} else {
			readiness = 'fermenting';
			message = 'Fermenting actively.';
		}
	} else if (input.tracksPh && latestPh != null) {
		readiness = phReached ? 'ph_reached' : 'ph_falling';
		message = phReached
			? `pH ${latestPh.toFixed(2)} has reached your ${input.targetPh!.toFixed(2)} target.`
			: input.targetPh != null
				? `pH ${latestPh.toFixed(2)}, heading for ${input.targetPh.toFixed(2)}.`
				: `pH ${latestPh.toFixed(2)}. Set a target pH to track progress.`;
	} else {
		readiness = 'no_readings';
		message = input.tracksPh
			? 'No pH readings yet.'
			: input.tracksGravity
				? 'No gravity readings yet. Log the original gravity first.'
				: 'No readings yet.';
	}

	return {
		og,
		currentGravity: current,
		abv: og != null && current != null ? abv(og, current) : null,
		attenuation: og != null && current != null ? apparentAttenuation(og, current) : null,
		gravityProgress,
		dropPerDay: rate,
		daysToTarget,
		stable,
		latestPh,
		phReached,
		latestTemperatureC,
		temperatureAlerts,
		readiness,
		message
	};
}
