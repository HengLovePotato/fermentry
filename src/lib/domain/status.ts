/**
 * The batch lifecycle.
 *
 *   planned ──start──▶ fermenting ──condition──▶ conditioning
 *                         │  │                      │   │
 *                         │  └────────package───────┼───┘──▶ packaged ──complete──▶ completed
 *                         └──────dump──────────────┴──────▶ dumped
 *
 * planned, fermenting and conditioning batches hold a vessel (see vessels.ts). A planned batch
 * that will not happen is deleted rather than dumped: nothing was spoiled.
 */
import type { IsoDay } from './dates.ts';
import { diffDays } from './dates.ts';
import { KINDS, type BatchKind } from './kinds.ts';

export const BATCH_STATUSES = [
	'planned',
	'fermenting',
	'conditioning',
	'packaged',
	'completed',
	'dumped'
] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

/** Statuses in which a batch occupies its vessel. */
export const VESSEL_HOLDING: readonly BatchStatus[] = ['planned', 'fermenting', 'conditioning'];
export const holdsVessel = (s: BatchStatus) => VESSEL_HOLDING.includes(s);

/** Statuses where the brewer is actively working the batch (tasks, readings). */
export const IN_PROGRESS: readonly BatchStatus[] = ['fermenting', 'conditioning'];

export const TRANSITIONS: Record<BatchStatus, readonly BatchStatus[]> = {
	planned: ['fermenting'],
	fermenting: ['conditioning', 'packaged', 'dumped'],
	conditioning: ['packaged', 'dumped'],
	packaged: ['completed'],
	completed: [],
	dumped: []
};

export const STATUS_LABELS: Record<BatchStatus, string> = {
	planned: 'Planned',
	fermenting: 'Fermenting',
	conditioning: 'Conditioning',
	packaged: 'Packaged',
	completed: 'Completed',
	dumped: 'Dumped'
};

/** The verb on the button that moves a batch into a status. */
export const ACTION_LABELS: Record<BatchStatus, string> = {
	planned: 'Plan',
	fermenting: 'Start fermenting',
	conditioning: 'Move to conditioning',
	packaged: 'Package',
	completed: 'Mark completed',
	dumped: 'Dump batch'
};

export const canTransition = (from: BatchStatus, to: BatchStatus) => TRANSITIONS[from].includes(to);

/** The facts a transition is checked against. */
export interface TransitionContext {
	status: BatchStatus;
	kind: BatchKind;
	plannedStart: IsoDay;
	startedOn: IsoDay | null;
	packagedOn: IsoDay | null;
	occupiedFrom: IsoDay;
	/** Gravity readings logged since the batch started. */
	gravityReadings: number;
	today: IsoDay;
}

export interface TransitionRequest {
	to: BatchStatus;
	on: IsoDay;
	note?: string | null;
	/** Only for "conditioning": rack into another vessel. */
	vesselId?: string | null;
}

/** Why a transition is not allowed, keyed by the request field it concerns. */
export type TransitionProblem = { field: 'to' | 'on' | 'note' | 'vesselId'; message: string };

/**
 * Checks a status change against the lifecycle and its guards. Returns the problems found
 * (empty when allowed). Vessel availability is checked separately, against the bookings.
 */
export function checkTransition(
	ctx: TransitionContext,
	req: TransitionRequest
): TransitionProblem[] {
	const problems: TransitionProblem[] = [];
	if (!canTransition(ctx.status, req.to)) {
		const allowed = TRANSITIONS[ctx.status];
		return [
			{
				field: 'to',
				message: allowed.length
					? `A ${STATUS_LABELS[ctx.status].toLowerCase()} batch can only move to ${allowed
							.map((s) => STATUS_LABELS[s].toLowerCase())
							.join(' or ')}.`
					: `A ${STATUS_LABELS[ctx.status].toLowerCase()} batch is finished and can’t change status.`
			}
		];
	}
	if (diffDays(ctx.today, req.on) > 0) {
		problems.push({ field: 'on', message: 'That date is in the future.' });
	}
	// Each step happens on or after the one before it. occupiedFrom is the start, or the day the
	// batch was racked into its current vessel.
	const earliest =
		req.to === 'completed' ? ctx.packagedOn : req.to === 'fermenting' ? null : ctx.occupiedFrom;
	if (earliest && req.on < earliest) {
		problems.push({
			field: 'on',
			message: `That date is before ${earliest}, when the last step happened.`
		});
	}
	if (req.to === 'dumped' && !req.note?.trim()) {
		problems.push({ field: 'note', message: 'Say what went wrong, so you can learn from it.' });
	}
	if (req.vesselId && req.to !== 'conditioning') {
		problems.push({
			field: 'vesselId',
			message: 'You can only rack into another vessel when conditioning.'
		});
	}
	if (req.to === 'packaged' && KINDS[ctx.kind].tracksGravity && ctx.gravityReadings === 0) {
		problems.push({
			field: 'to',
			message: 'Log a final gravity reading before packaging, so the ABV can be worked out.'
		});
	}
	return problems;
}
