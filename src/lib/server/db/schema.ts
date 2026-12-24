import { relations, sql } from 'drizzle-orm';
import {
	check,
	date,
	foreignKey,
	index,
	integer,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { BATCH_KINDS, VESSEL_KINDS } from '#lib/domain/kinds.ts';
import { BATCH_STATUSES } from '#lib/domain/status.ts';

export const batchKind = pgEnum('batch_kind', BATCH_KINDS);
export const vesselKind = pgEnum('vessel_kind', VESSEL_KINDS);
/** See src/lib/domain/status.ts for the lifecycle. */
export const batchStatus = pgEnum('batch_status', BATCH_STATUSES);

const timestamps = {
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
};

const liters = (name: string) => numeric(name, { precision: 7, scale: 2, mode: 'number' });
const gravity = (name: string) => numeric(name, { precision: 4, scale: 3, mode: 'number' });
const ph = (name: string) => numeric(name, { precision: 4, scale: 2, mode: 'number' });
const celsius = (name: string) => numeric(name, { precision: 4, scale: 1, mode: 'number' });
const day = (name: string) => date(name, { mode: 'string' });

export const users = pgTable(
	'users',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		email: text('email').notNull(),
		displayName: text('display_name').notNull(),
		passwordHash: text('password_hash').notNull(),
		timeZone: text('time_zone').notNull().default('UTC'),
		...timestamps
	},
	(t) => [
		uniqueIndex('users_email_lower_key').on(sql`lower(${t.email})`),
		check('users_display_name_length', sql`char_length(${t.displayName}) BETWEEN 1 AND 60`)
	]
);

export const sessions = pgTable(
	'sessions',
	{
		/** SHA-256 of the session token, hex. The raw token only lives in the user's cookie. */
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('sessions_user_id_idx').on(t.userId)]
);

export const vessels = pgTable(
	'vessels',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		kind: vesselKind('kind').notNull().default('bucket'),
		capacityLiters: liters('capacity_liters').notNull(),
		notes: text('notes'),
		/** Archived vessels keep their history but take no new batches. */
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		...timestamps
	},
	(t) => [
		uniqueIndex('vessels_user_name_key').on(t.userId, sql`lower(${t.name})`),
		/** Target of the composite foreign key that keeps batches in their owner's vessels. */
		unique('vessels_id_user_key').on(t.id, t.userId),
		check('vessels_capacity_range', sql`${t.capacityLiters} > 0 AND ${t.capacityLiters} <= 5000`),
		check('vessels_name_length', sql`char_length(${t.name}) BETWEEN 1 AND 60`)
	]
);

export const recipes = pgTable(
	'recipes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		kind: batchKind('kind').notNull(),
		style: text('style'),
		/** Days the batch usually holds its vessel; the default booking length for new batches. */
		durationDays: integer('duration_days').notNull(),
		targetOg: gravity('target_og'),
		targetFg: gravity('target_fg'),
		targetPh: ph('target_ph'),
		tempMinC: celsius('temp_min_c'),
		tempMaxC: celsius('temp_max_c'),
		notes: text('notes'),
		...timestamps
	},
	(t) => [
		index('recipes_user_id_idx').on(t.userId),
		check('recipes_duration_range', sql`${t.durationDays} BETWEEN 1 AND 730`),
		check(
			'recipes_gravity_order',
			sql`${t.targetOg} IS NULL OR ${t.targetFg} IS NULL OR ${t.targetFg} < ${t.targetOg}`
		),
		check(
			'recipes_temp_order',
			sql`${t.tempMinC} IS NULL OR ${t.tempMaxC} IS NULL OR ${t.tempMinC} <= ${t.tempMaxC}`
		)
	]
);

export const recipeSteps = pgTable(
	'recipe_steps',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		recipeId: uuid('recipe_id')
			.notNull()
			.references(() => recipes.id, { onDelete: 'cascade' }),
		/** Days from the start of a batch; negative for prep (e.g. a yeast starter the day before). */
		dayOffset: integer('day_offset').notNull(),
		title: text('title').notNull(),
		notes: text('notes'),
		position: integer('position').notNull().default(0)
	},
	(t) => [
		index('recipe_steps_recipe_idx').on(t.recipeId, t.dayOffset, t.position),
		check('recipe_steps_offset_range', sql`${t.dayOffset} BETWEEN -14 AND 365`)
	]
);

export const batches = pgTable(
	'batches',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
		vesselId: uuid('vessel_id').notNull(),
		name: text('name').notNull(),
		kind: batchKind('kind').notNull(),
		status: batchStatus('status').notNull().default('planned'),
		volumeLiters: liters('volume_liters').notNull(),
		plannedStart: day('planned_start').notNull(),
		startedOn: day('started_on'),
		packagedOn: day('packaged_on'),
		finishedOn: day('finished_on'),
		/** The vessel booking, half-open [from, until). Kept free of overlaps by an exclusion
		 * constraint in migration 0001 while the batch holds its vessel. */
		occupiedFrom: day('occupied_from').notNull(),
		occupiedUntil: day('occupied_until').notNull(),
		og: gravity('og'),
		targetFg: gravity('target_fg'),
		targetPh: ph('target_ph'),
		tempMinC: celsius('temp_min_c'),
		tempMaxC: celsius('temp_max_c'),
		notes: text('notes'),
		...timestamps
	},
	(t) => [
		foreignKey({
			name: 'batches_vessel_owner_fk',
			columns: [t.vesselId, t.userId],
			foreignColumns: [vessels.id, vessels.userId]
		}).onDelete('restrict'),
		index('batches_user_status_idx').on(t.userId, t.status),
		index('batches_vessel_idx').on(t.vesselId, t.occupiedFrom),
		check('batches_volume_positive', sql`${t.volumeLiters} > 0`),
		check('batches_booking_order', sql`${t.occupiedUntil} >= ${t.occupiedFrom}`),
		check('batches_name_length', sql`char_length(${t.name}) BETWEEN 1 AND 80`),
		check(
			'batches_started_when_running',
			sql`(${t.status} = 'planned') = (${t.startedOn} IS NULL)`
		),
		check(
			'batches_packaged_dates',
			sql`(${t.status} IN ('packaged', 'completed')) = (${t.packagedOn} IS NOT NULL)`
		),
		check(
			'batches_finished_dates',
			sql`(${t.status} IN ('completed', 'dumped')) = (${t.finishedOn} IS NOT NULL)`
		),
		check('batches_og_range', sql`${t.og} IS NULL OR ${t.og} BETWEEN 0.980 AND 1.200`),
		check('batches_fg_range', sql`${t.targetFg} IS NULL OR ${t.targetFg} BETWEEN 0.980 AND 1.200`),
		check('batches_ph_range', sql`${t.targetPh} IS NULL OR ${t.targetPh} BETWEEN 0 AND 14`),
		check(
			'batches_temp_order',
			sql`${t.tempMinC} IS NULL OR ${t.tempMaxC} IS NULL OR ${t.tempMinC} <= ${t.tempMaxC}`
		)
	]
);

export const batchTasks = pgTable(
	'batch_tasks',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		batchId: uuid('batch_id')
			.notNull()
			.references(() => batches.id, { onDelete: 'cascade' }),
		dayOffset: integer('day_offset').notNull(),
		title: text('title').notNull(),
		notes: text('notes'),
		position: integer('position').notNull().default(0),
		doneAt: timestamp('done_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('batch_tasks_batch_idx').on(t.batchId, t.dayOffset),
		check('batch_tasks_offset_range', sql`${t.dayOffset} BETWEEN -14 AND 365`),
		check('batch_tasks_title_length', sql`char_length(${t.title}) BETWEEN 1 AND 120`)
	]
);

export const readings = pgTable(
	'readings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		batchId: uuid('batch_id')
			.notNull()
			.references(() => batches.id, { onDelete: 'cascade' }),
		takenAt: timestamp('taken_at', { withTimezone: true }).notNull(),
		gravity: gravity('gravity'),
		ph: ph('ph'),
		temperatureC: celsius('temperature_c'),
		note: text('note'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('readings_batch_time_idx').on(t.batchId, t.takenAt),
		check(
			'readings_has_measurement',
			sql`${t.gravity} IS NOT NULL OR ${t.ph} IS NOT NULL OR ${t.temperatureC} IS NOT NULL`
		),
		check(
			'readings_gravity_range',
			sql`${t.gravity} IS NULL OR ${t.gravity} BETWEEN 0.980 AND 1.200`
		),
		check('readings_ph_range', sql`${t.ph} IS NULL OR ${t.ph} BETWEEN 0 AND 14`),
		check(
			'readings_temp_range',
			sql`${t.temperatureC} IS NULL OR ${t.temperatureC} BETWEEN -20 AND 100`
		)
	]
);

/** Status history: one row per transition (and one for creation). */
export const batchEvents = pgTable(
	'batch_events',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		batchId: uuid('batch_id')
			.notNull()
			.references(() => batches.id, { onDelete: 'cascade' }),
		fromStatus: batchStatus('from_status'),
		toStatus: batchStatus('to_status').notNull(),
		happenedOn: day('happened_on').notNull(),
		note: text('note'),
		fromVesselId: uuid('from_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
		toVesselId: uuid('to_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
		/** clock_timestamp() so events written in one transaction still sort in order. */
		createdAt: timestamp('created_at', { withTimezone: true })
			.notNull()
			.default(sql`clock_timestamp()`)
	},
	(t) => [index('batch_events_batch_idx').on(t.batchId, t.createdAt)]
);

export const usersRelations = relations(users, ({ many }) => ({
	vessels: many(vessels),
	recipes: many(recipes),
	batches: many(batches)
}));
export const vesselsRelations = relations(vessels, ({ one, many }) => ({
	user: one(users, { fields: [vessels.userId], references: [users.id] }),
	batches: many(batches)
}));
export const recipesRelations = relations(recipes, ({ one, many }) => ({
	user: one(users, { fields: [recipes.userId], references: [users.id] }),
	steps: many(recipeSteps)
}));
export const recipeStepsRelations = relations(recipeSteps, ({ one }) => ({
	recipe: one(recipes, { fields: [recipeSteps.recipeId], references: [recipes.id] })
}));
export const batchesRelations = relations(batches, ({ one, many }) => ({
	user: one(users, { fields: [batches.userId], references: [users.id] }),
	vessel: one(vessels, { fields: [batches.vesselId], references: [vessels.id] }),
	recipe: one(recipes, { fields: [batches.recipeId], references: [recipes.id] }),
	tasks: many(batchTasks),
	readings: many(readings),
	events: many(batchEvents)
}));
export const batchTasksRelations = relations(batchTasks, ({ one }) => ({
	batch: one(batches, { fields: [batchTasks.batchId], references: [batches.id] })
}));
export const readingsRelations = relations(readings, ({ one }) => ({
	batch: one(batches, { fields: [readings.batchId], references: [batches.id] })
}));
export const batchEventsRelations = relations(batchEvents, ({ one }) => ({
	batch: one(batches, { fields: [batchEvents.batchId], references: [batches.id] })
}));

export type User = typeof users.$inferSelect;
export type Vessel = typeof vessels.$inferSelect;
export type Recipe = typeof recipes.$inferSelect;
export type RecipeStep = typeof recipeSteps.$inferSelect;
export type Batch = typeof batches.$inferSelect;
export type BatchTask = typeof batchTasks.$inferSelect;
export type ReadingRow = typeof readings.$inferSelect;
export type BatchEvent = typeof batchEvents.$inferSelect;
