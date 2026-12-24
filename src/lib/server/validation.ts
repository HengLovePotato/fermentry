/**
 * Input schemas shared by the REST API and the form actions. Forms send strings, so optional
 * fields treat "" as null and numbers accept numeric strings.
 */
import { z } from 'zod';
import { isIsoDay, isLocalDateTime, isValidTimeZone } from '#lib/domain/dates.ts';
import { BATCH_KINDS, VESSEL_KINDS } from '#lib/domain/kinds.ts';
import { GRAVITY_MAX, GRAVITY_MIN } from '#lib/domain/readings.ts';
import { BATCH_STATUSES } from '#lib/domain/status.ts';
import { MAX_DURATION_DAYS, MIN_DURATION_DAYS } from '#lib/domain/vessels.ts';

export const MIN_OFFSET = -14;
export const MAX_OFFSET = 365;

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const optionalText = (max: number, label: string) =>
	z.preprocess(
		emptyToNull,
		z.string().trim().max(max, `${label} can be at most ${max} characters.`).nullable().optional()
	);

const requiredText = (max: number, missing: string) =>
	z.string({ error: missing }).trim().min(1, missing).max(max, `Use at most ${max} characters.`);

const num = (min: number, max: number, label: string, places: number) =>
	z.coerce
		.number({ error: `${label} must be a number.` })
		.refine(Number.isFinite, `${label} must be a number.`)
		.refine(
			(n) => Math.abs(Math.round(n * 10 ** places) - n * 10 ** places) < 1e-6,
			`${label} can have at most ${places} decimal places.`
		)
		.refine((n) => n >= min, `${label} must be at least ${min}.`)
		.refine((n) => n <= max, `${label} must be at most ${max}.`);

const int = (min: number, max: number, label: string) =>
	z.coerce
		.number({ error: `${label} must be a number.` })
		.int(`${label} must be a whole number.`)
		.min(min, `${label} must be at least ${min}.`)
		.max(max, `${label} must be at most ${max}.`);

const optional = <T extends z.ZodType>(schema: T) =>
	z.preprocess(emptyToNull, schema.nullable().optional());

const isoDay = (label: string) =>
	z
		.string({ error: `${label} is required.` })
		.refine(isIsoDay, `${label} must be a date like 2026-12-25.`);

const gravity = (label: string) => num(GRAVITY_MIN, GRAVITY_MAX, label, 3);
const ph = (label: string) => num(0, 14, label, 2);
const celsius = (label: string) => num(-20, 100, label, 1);
const liters = (label: string) => num(0.1, 5000, label, 2);
const duration = (label: string) => int(MIN_DURATION_DAYS, MAX_DURATION_DAYS, label);

export const uuidSchema = z.uuid();

// ── Accounts ────────────────────────────────────────────────────────────────

export const emailSchema = z
	.string({ error: 'Enter your email address.' })
	.trim()
	.toLowerCase()
	.pipe(z.email('Enter a valid email address.').max(254));

export const passwordSchema = z
	.string({ error: 'Enter a password.' })
	.min(10, 'Use at least 10 characters.')
	.max(200, 'Use at most 200 characters.');

export const timeZoneSchema = z
	.string()
	.trim()
	.refine(isValidTimeZone, 'Choose a valid time zone, such as Europe/London.');

export const displayNameSchema = requiredText(60, 'Enter your name.');

export const registerSchema = z.object({
	email: emailSchema,
	password: passwordSchema,
	displayName: displayNameSchema,
	timeZone: z.preprocess(emptyToUndefined, timeZoneSchema.optional())
});

export const loginSchema = z.object({
	email: emailSchema,
	password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200)
});

export const profileSchema = z
	.object({ displayName: displayNameSchema, timeZone: timeZoneSchema })
	.partial();

export const passwordChangeSchema = z.object({
	currentPassword: z
		.string({ error: 'Enter your current password.' })
		.min(1, 'Enter your current password.')
		.max(200),
	newPassword: passwordSchema
});

// ── Vessels ─────────────────────────────────────────────────────────────────

const vesselFields = {
	name: requiredText(60, 'Name the vessel.'),
	kind: z.enum(VESSEL_KINDS, { error: 'Choose a vessel type.' }),
	capacityLiters: liters('Capacity'),
	notes: optionalText(1000, 'Notes')
};

export const vesselSchema = z.object(vesselFields);
export const vesselPatchSchema = z
	.object(vesselFields)
	.partial()
	.extend({ archived: z.boolean().optional() });

// ── Recipes ─────────────────────────────────────────────────────────────────

const offset = int(MIN_OFFSET, MAX_OFFSET, 'Day');

export const stepSchema = z.object({
	dayOffset: offset,
	title: requiredText(120, 'Describe the step.'),
	notes: optionalText(500, 'Notes')
});

const targets = {
	targetFg: optional(gravity('Target FG')),
	targetPh: optional(ph('Target pH')),
	tempMinC: optional(celsius('Lowest temperature')),
	tempMaxC: optional(celsius('Highest temperature'))
};

type Ordered = {
	targetOg?: number | null;
	og?: number | null;
	targetFg?: number | null;
	tempMinC?: number | null;
	tempMaxC?: number | null;
};

/** Cross-field checks shared by recipes and batches. */
function orderChecks(value: Ordered, ctx: z.RefinementCtx) {
	const og = value.targetOg ?? value.og;
	if (og != null && value.targetFg != null && value.targetFg >= og) {
		ctx.addIssue({
			code: 'custom',
			path: ['targetFg'],
			message: 'The final gravity has to be below the original gravity.'
		});
	}
	if (value.tempMinC != null && value.tempMaxC != null && value.tempMinC > value.tempMaxC) {
		ctx.addIssue({
			code: 'custom',
			path: ['tempMaxC'],
			message: 'The highest temperature can’t be below the lowest.'
		});
	}
}

const recipeFields = {
	name: requiredText(80, 'Name the recipe.'),
	kind: z.enum(BATCH_KINDS, { error: 'Choose what it ferments.' }),
	style: optionalText(80, 'Style'),
	durationDays: duration('Days in the vessel'),
	targetOg: optional(gravity('Target OG')),
	...targets,
	notes: optionalText(4000, 'Notes'),
	steps: z.array(stepSchema).max(40, 'Use at most 40 steps.').default([])
};

export const recipeSchema = z.object(recipeFields).superRefine(orderChecks);

// ── Batches ─────────────────────────────────────────────────────────────────

export const batchSchema = z
	.object({
		name: requiredText(80, 'Name the batch.'),
		recipeId: optional(z.uuid('Choose a recipe from the list.')),
		/** Optional when a recipe is chosen: the recipe's kind is used. */
		kind: optional(z.enum(BATCH_KINDS, { error: 'Choose what it ferments.' })),
		vesselId: z.uuid('Choose a vessel.'),
		volumeLiters: liters('Volume'),
		plannedStart: isoDay('Start date'),
		/** Days to book the vessel. Defaults to the recipe's, or 14. */
		durationDays: optional(duration('Days in the vessel')),
		og: optional(gravity('Original gravity')),
		...targets,
		notes: optionalText(4000, 'Notes')
	})
	.superRefine(orderChecks);

export const batchPatchSchema = z
	.object({
		name: requiredText(80, 'Name the batch.'),
		volumeLiters: liters('Volume'),
		/** Only while planned. */
		vesselId: z.uuid('Choose a vessel.'),
		/** Only while planned: moves the booking, keeping its length. */
		plannedStart: isoDay('Start date'),
		/** While the batch holds its vessel: the day it should be free again. */
		expectedEnd: isoDay('Expected end'),
		og: optional(gravity('Original gravity')),
		...targets,
		notes: optionalText(4000, 'Notes')
	})
	.partial()
	.superRefine(orderChecks);

export const transitionSchema = z.object({
	to: z.enum(BATCH_STATUSES, { error: 'Choose a valid status.' }),
	on: z.preprocess(emptyToUndefined, isoDay('Date').optional()),
	note: optionalText(1000, 'Note'),
	vesselId: optional(z.uuid('Choose a vessel.'))
});

export const batchListSchema = z.object({
	view: z.preprocess(
		emptyToUndefined,
		z.enum(['active', 'planned', 'finished', 'all'], { error: 'Unknown view.' }).default('active')
	)
});

// ── Readings and tasks ──────────────────────────────────────────────────────

/** An ISO instant with an offset, or a wall-clock time in the brewer's zone (datetime-local). */
const takenAt = z
	.string()
	.refine(
		(v) => isLocalDateTime(v) || (!Number.isNaN(Date.parse(v)) && /[zZ]|[+-]\d{2}:?\d{2}$/.test(v)),
		'Enter when the reading was taken, like 2026-12-25T08:30.'
	);

export const readingSchema = z
	.object({
		takenAt: z.preprocess(emptyToUndefined, takenAt.optional()),
		gravity: optional(gravity('Gravity')),
		ph: optional(ph('pH')),
		temperatureC: optional(celsius('Temperature')),
		note: optionalText(500, 'Note')
	})
	.refine((r) => r.gravity != null || r.ph != null || r.temperatureC != null, {
		path: ['gravity'],
		message: 'Enter at least one measurement: gravity, pH or temperature.'
	});

const taskFields = {
	title: requiredText(120, 'Describe the task.'),
	notes: optionalText(500, 'Notes'),
	dayOffset: z.preprocess(emptyToUndefined, offset.optional()),
	dueOn: z.preprocess(emptyToUndefined, isoDay('Due date').optional())
};

export const taskSchema = z
	.object(taskFields)
	.refine((t) => (t.dayOffset === undefined) !== (t.dueOn === undefined), {
		path: ['dueOn'],
		message: 'Give either a due date or a day number.'
	});

export const taskPatchSchema = z
	.object({ ...taskFields, done: z.boolean().optional() })
	.partial()
	.refine((t) => t.dayOffset === undefined || t.dueOn === undefined, {
		path: ['dueOn'],
		message: 'Give either a due date or a day number, not both.'
	});

export const availabilitySchema = z.object({
	from: z.preprocess(emptyToUndefined, isoDay('From').optional()),
	days: z.preprocess(emptyToUndefined, duration('Days').default(14))
});

export const boardSchema = z.object({
	from: z.preprocess(emptyToUndefined, isoDay('From').optional()),
	weeks: z.preprocess(emptyToUndefined, int(2, 26, 'Weeks').default(8))
});

export type BatchInput = z.input<typeof batchSchema>;
export type RecipeInput = z.input<typeof recipeSchema>;
