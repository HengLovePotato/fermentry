/**
 * Demo data: two brewers with vessels, recipes and batches at every stage, dated relative to
 * today so the demo always looks current. Idempotent: the demo accounts are deleted (with all
 * their data, by cascade) and created again; other accounts are left alone.
 */
import { inArray } from 'drizzle-orm';
import { addDays, todayIn, zonedLocalToUtc, type IsoDay } from '#lib/domain/dates.ts';
import type { BatchKind, VesselKind } from '#lib/domain/kinds.ts';
import type { BatchStatus } from '#lib/domain/status.ts';
import { hashPassword } from '#lib/server/auth/password.ts';
import { db } from '#lib/server/db/index.ts';
import {
	batchEvents,
	batchTasks,
	batches,
	readings,
	recipeSteps,
	recipes,
	users,
	vessels
} from '#lib/server/db/schema.ts';

export const DEMO_PASSWORD = 'fermentry-demo';
export const DEMO_USERS = [
	{ email: 'demo@fermentry.app', displayName: 'Ana Reyes', timeZone: 'Asia/Kuala_Lumpur' },
	{ email: 'pickles@fermentry.app', displayName: 'Sam Okafor', timeZone: 'Europe/London' }
] as const;

type Step = [day: number, title: string, notes?: string];

interface RecipeSeed {
	key: string;
	name: string;
	kind: BatchKind;
	style?: string;
	durationDays: number;
	targetOg?: number;
	targetFg?: number;
	targetPh?: number;
	tempMinC?: number;
	tempMaxC?: number;
	notes?: string;
	steps: Step[];
}

/** [day after start, hour, gravity, pH, temperature, note] */
type ReadingSeed = [number, number, number | null, number | null, number | null, string?];

interface BatchSeed {
	name: string;
	recipe?: string;
	kind: BatchKind;
	vessel: string;
	volume: number;
	/** Start relative to today. */
	start: number;
	duration: number;
	status: BatchStatus;
	og?: number;
	targetFg?: number;
	targetPh?: number;
	tempMinC?: number;
	tempMaxC?: number;
	notes?: string;
	/** Rack into another vessel: [day after start, vessel key, note]. */
	rack?: [number, string, string];
	/** Day after start it was packaged / finished. */
	packaged?: number;
	finished?: number;
	dumpNote?: string;
	readings?: ReadingSeed[];
	/** Extra tasks on top of the recipe's. */
	tasks?: Step[];
	/** Tasks are ticked off up to this many days ago (default: all past tasks done). */
	openFrom?: number;
}

interface UserSeed {
	vessels: { key: string; name: string; kind: VesselKind; capacity: number; notes?: string }[];
	recipes: RecipeSeed[];
	batches: BatchSeed[];
}

const ANA: UserSeed = {
	vessels: [
		{
			key: 'zilla',
			name: 'Fermzilla 27 L',
			kind: 'conical',
			capacity: 27,
			notes: 'Pressure-capable; spunding valve in the drawer.'
		},
		{ key: 'bucket', name: 'Blue bucket', kind: 'bucket', capacity: 30 },
		{
			key: 'carboy',
			name: 'Glass carboy',
			kind: 'carboy',
			capacity: 23,
			notes: 'Use the carboy handle. Heavy when full.'
		},
		{ key: 'demijohn', name: '5 L demijohn', kind: 'carboy', capacity: 5 },
		{ key: 'keg', name: 'Corny keg 1', kind: 'keg', capacity: 19 }
	],
	recipes: [
		{
			key: 'ipa',
			name: 'West Coast IPA',
			kind: 'beer',
			style: 'American IPA',
			durationDays: 21,
			targetOg: 1.062,
			targetFg: 1.011,
			tempMinC: 18,
			tempMaxC: 20,
			notes:
				'Pale malt base, 5% crystal. Bitter with Magnum, whirlpool and dry hop with Citra and Simcoe.',
			steps: [
				[-1, 'Make a 1.5 L yeast starter', 'US-05 slurry or a fresh pack'],
				[0, 'Brew, chill to 18 °C and pitch'],
				[2, 'Check krausen and airlock activity'],
				[5, 'First dry hop', '50 g Citra'],
				[10, 'Second dry hop', '50 g Simcoe'],
				[14, 'Start daily gravity readings'],
				[18, 'Cold crash to 2 °C'],
				[21, 'Keg and carbonate']
			]
		},
		{
			key: 'pale',
			name: 'Hazy Pale Ale',
			kind: 'beer',
			style: 'New England Pale',
			durationDays: 18,
			targetOg: 1.052,
			targetFg: 1.012,
			tempMinC: 19,
			tempMaxC: 21,
			steps: [
				[0, 'Brew and pitch London III'],
				[2, 'Biotransformation dry hop', '40 g Galaxy, during active fermentation'],
				[7, 'Dry hop', '60 g Citra + Mosaic'],
				[12, 'Check gravity'],
				[15, 'Soft crash to 10 °C'],
				[18, 'Closed transfer to keg']
			]
		},
		{
			key: 'cider',
			name: 'Dry Farmhouse Cider',
			kind: 'cider',
			durationDays: 28,
			targetOg: 1.05,
			targetFg: 0.998,
			tempMinC: 14,
			tempMaxC: 18,
			steps: [
				[0, 'Press or pour juice, add pectic enzyme, pitch'],
				[2, 'Add yeast nutrient'],
				[14, 'Check gravity'],
				[21, 'Rack off the lees'],
				[28, 'Bottle with priming sugar']
			]
		},
		{
			key: 'mead',
			name: 'Orange Blossom Mead',
			kind: 'mead',
			durationDays: 60,
			targetOg: 1.1,
			targetFg: 1.005,
			tempMinC: 16,
			tempMaxC: 20,
			notes: 'Staggered nutrient additions (TOSNA). Degas gently each time.',
			steps: [
				[0, 'Mix honey and water, pitch 71B'],
				[1, 'Nutrients 1/4 and degas'],
				[2, 'Nutrients 2/4 and degas'],
				[3, 'Nutrients 3/4 and degas'],
				[7, 'Final nutrients at the 1/3 sugar break'],
				[30, 'Rack to secondary'],
				[60, 'Taste, then bottle or age longer']
			]
		}
	],
	batches: [
		{
			name: 'IPA #3',
			recipe: 'ipa',
			kind: 'beer',
			vessel: 'zilla',
			volume: 21,
			start: -75,
			duration: 21,
			status: 'completed',
			og: 1.061,
			targetFg: 1.011,
			tempMinC: 18,
			tempMaxC: 20,
			packaged: 22,
			finished: 65,
			notes: 'Great hop aroma. Slightly too bitter: drop the 60-minute addition by 10 g next time.',
			readings: [
				[0, 9, 1.061, null, 18.5, 'Brew day'],
				[3, 20, 1.03, null, 19.5],
				[8, 9, 1.014, null, 19],
				[17, 9, 1.011, null, 19],
				[19, 9, 1.011, null, 2.5],
				[21, 9, 1.011, null, 2]
			]
		},
		{
			name: 'Cider 2026',
			recipe: 'cider',
			kind: 'cider',
			vessel: 'carboy',
			volume: 19,
			start: -38,
			duration: 28,
			status: 'packaged',
			og: 1.052,
			targetFg: 0.998,
			tempMinC: 14,
			tempMaxC: 18,
			packaged: 30,
			notes: 'Bottled with 6 g/L priming sugar. Open the first bottle after two weeks.',
			tasks: [[44, 'Open a test bottle', 'Check carbonation before chilling the rest']],
			readings: [
				[0, 10, 1.052, null, 16],
				[7, 10, 1.018, null, 17],
				[14, 10, 1.002, null, 16],
				[26, 10, 0.998, null, 15],
				[28, 10, 0.998, null, 15],
				[30, 10, 0.998, null, 15]
			]
		},
		{
			name: 'IPA #4',
			recipe: 'ipa',
			kind: 'beer',
			vessel: 'zilla',
			volume: 21,
			start: -9,
			duration: 21,
			status: 'fermenting',
			og: 1.063,
			targetFg: 1.011,
			tempMinC: 18,
			tempMaxC: 20,
			notes: 'Same as #3 with 10 g less Magnum.',
			readings: [
				[0, 21, 1.063, null, 18, 'Pitched at 18 °C'],
				[2, 8, 1.044, null, 19.5],
				[4, 8, 1.026, null, 20.5, 'Ramped up for the finish'],
				[6, 8, 1.017, null, 20],
				[8, 8, 1.013, null, 19.5]
			]
		},
		{
			name: 'Orange blossom mead',
			recipe: 'mead',
			kind: 'mead',
			vessel: 'bucket',
			volume: 4.2,
			start: -52,
			duration: 60,
			status: 'conditioning',
			og: 1.104,
			targetFg: 1.005,
			tempMinC: 16,
			tempMaxC: 20,
			rack: [40, 'demijohn', 'Racked off the gross lees into the demijohn'],
			readings: [
				[0, 9, 1.104, null, 18],
				[7, 9, 1.07, null, 19],
				[21, 9, 1.024, null, 18],
				[35, 9, 1.008, null, 18],
				[46, 9, 1.006, null, 17],
				[49, 9, 1.006, null, 17],
				[51, 9, 1.006, null, 17]
			]
		},
		{
			name: 'Cherry melomel',
			kind: 'mead',
			vessel: 'bucket',
			volume: 18,
			start: -35,
			duration: 30,
			status: 'fermenting',
			og: 1.09,
			targetFg: 1.01,
			tempMinC: 16,
			tempMaxC: 20,
			notes: '2 kg sour cherries in a mesh bag. Taking longer than planned.',
			tasks: [
				[3, 'Punch down the fruit cap'],
				[10, 'Punch down the fruit cap'],
				[28, 'Remove the fruit bag'],
				[36, 'Check gravity again']
			],
			readings: [
				[0, 9, 1.09, null, 17],
				[10, 9, 1.05, null, 21.5, 'Too warm: moved to the garage'],
				[20, 9, 1.028, null, 18],
				[30, 9, 1.02, null, 17],
				[34, 9, 1.018, null, 17]
			]
		},
		{
			name: 'Hazy Pale #1',
			recipe: 'pale',
			kind: 'beer',
			vessel: 'carboy',
			volume: 19,
			start: 3,
			duration: 18,
			status: 'planned',
			targetFg: 1.012,
			tempMinC: 19,
			tempMaxC: 21,
			notes: 'Order Galaxy and London III by Monday.'
		},
		{
			name: 'IPA #5',
			recipe: 'ipa',
			kind: 'beer',
			vessel: 'zilla',
			volume: 21,
			start: 14,
			duration: 21,
			status: 'planned',
			targetFg: 1.011,
			tempMinC: 18,
			tempMaxC: 20
		},
		{
			name: 'Wild ale experiment',
			kind: 'beer',
			vessel: 'carboy',
			volume: 10,
			start: -60,
			duration: 20,
			status: 'dumped',
			og: 1.048,
			finished: 18,
			dumpNote: 'Acetobacter: smelled of vinegar. Sanitise the carboy bung properly next time.',
			readings: [
				[0, 9, 1.048, null, 21],
				[10, 9, 1.02, null, 22],
				[18, 9, 1.012, 3.2, 22, 'Vinegar smell, film on top']
			]
		}
	]
};

const SAM: UserSeed = {
	vessels: [
		{
			key: 'crock',
			name: '5 L stoneware crock',
			kind: 'crock',
			capacity: 5,
			notes: 'Water-seal moat: keep it topped up.'
		},
		{ key: 'jarA', name: 'Kimchi jar A', kind: 'jar', capacity: 2 },
		{ key: 'jarB', name: 'Kimchi jar B', kind: 'jar', capacity: 2 },
		{ key: 'booch', name: 'Kombucha jar', kind: 'jar', capacity: 4 }
	],
	recipes: [
		{
			key: 'kimchi',
			name: 'Napa cabbage kimchi',
			kind: 'vegetables',
			style: 'Baechu kimchi',
			durationDays: 5,
			targetPh: 4.2,
			tempMinC: 18,
			tempMaxC: 22,
			steps: [
				[0, 'Salt cabbage, rinse, mix with paste, pack the jar'],
				[1, 'Press down below the brine and burp the jar'],
				[2, 'Burp the jar and taste'],
				[3, 'Check pH'],
				[5, 'Move to the fridge']
			]
		},
		{
			key: 'kraut',
			name: 'Caraway sauerkraut',
			kind: 'vegetables',
			durationDays: 21,
			targetPh: 3.6,
			tempMinC: 17,
			tempMaxC: 21,
			steps: [
				[0, 'Shred, salt at 2% and pack under a weight'],
				[3, 'Check the brine covers everything'],
				[7, 'Taste and skim'],
				[14, 'Check pH'],
				[21, 'Jar and refrigerate']
			]
		},
		{
			key: 'f1',
			name: 'Kombucha first ferment',
			kind: 'kombucha',
			durationDays: 10,
			targetPh: 3.0,
			tempMinC: 22,
			tempMaxC: 27,
			steps: [
				[0, 'Brew sweet tea, cool, add starter and SCOBY'],
				[6, 'Taste through a straw'],
				[8, 'Check pH'],
				[10, 'Bottle for second ferment with fruit']
			]
		}
	],
	batches: [
		{
			name: 'Winter kraut',
			recipe: 'kraut',
			kind: 'vegetables',
			vessel: 'crock',
			volume: 4,
			start: -40,
			duration: 21,
			status: 'completed',
			targetPh: 3.6,
			packaged: 22,
			finished: 38,
			readings: [
				[3, 9, null, 4.6, 19],
				[7, 9, null, 4.0, 18],
				[14, 9, null, 3.7, 18],
				[21, 9, null, 3.5, 18]
			]
		},
		{
			name: 'Kimchi batch 12',
			recipe: 'kimchi',
			kind: 'vegetables',
			vessel: 'jarA',
			volume: 1.6,
			start: -2,
			duration: 5,
			status: 'fermenting',
			targetPh: 4.2,
			tempMinC: 18,
			tempMaxC: 22,
			readings: [
				[0, 19, null, 5.6, 20],
				[1, 19, null, 5.0, 21],
				[2, 8, null, 4.6, 21]
			]
		},
		{
			name: 'Jasmine kombucha',
			recipe: 'f1',
			kind: 'kombucha',
			vessel: 'booch',
			volume: 3.5,
			start: -7,
			duration: 10,
			status: 'fermenting',
			targetPh: 3.0,
			tempMinC: 22,
			tempMaxC: 27,
			readings: [
				[0, 18, null, 4.4, 23],
				[4, 18, null, 3.6, 24],
				[6, 18, null, 3.3, 24, 'Still a bit sweet']
			]
		},
		{
			name: 'Kimchi batch 13',
			recipe: 'kimchi',
			kind: 'vegetables',
			vessel: 'jarB',
			volume: 1.6,
			start: 1,
			duration: 5,
			status: 'planned',
			targetPh: 4.2,
			tempMinC: 18,
			tempMaxC: 22
		}
	]
};

const at = (day: IsoDay, hour: number, tz: string) =>
	zonedLocalToUtc(`${day}T${String(hour).padStart(2, '0')}:00`, tz);

async function seedUser(
	demo: (typeof DEMO_USERS)[number],
	data: UserSeed,
	passwordHash: string,
	now: Date
) {
	const tz = demo.timeZone;
	const today = todayIn(tz, now);
	return db().transaction(async (tx) => {
		const [user] = await tx
			.insert(users)
			.values({ email: demo.email, displayName: demo.displayName, timeZone: tz, passwordHash })
			.returning();
		const userId = user!.id;

		const vesselIds = new Map<string, string>();
		for (const v of data.vessels) {
			const [row] = await tx
				.insert(vessels)
				.values({
					userId,
					name: v.name,
					kind: v.kind,
					capacityLiters: v.capacity,
					notes: v.notes ?? null
				})
				.returning({ id: vessels.id });
			vesselIds.set(v.key, row!.id);
		}

		const recipeIds = new Map<string, { id: string; steps: Step[] }>();
		for (const r of data.recipes) {
			const [row] = await tx
				.insert(recipes)
				.values({
					userId,
					name: r.name,
					kind: r.kind,
					style: r.style ?? null,
					durationDays: r.durationDays,
					targetOg: r.targetOg ?? null,
					targetFg: r.targetFg ?? null,
					targetPh: r.targetPh ?? null,
					tempMinC: r.tempMinC ?? null,
					tempMaxC: r.tempMaxC ?? null,
					notes: r.notes ?? null
				})
				.returning({ id: recipes.id });
			recipeIds.set(r.key, { id: row!.id, steps: r.steps });
			await tx.insert(recipeSteps).values(
				r.steps.map(([dayOffset, title, notes], position) => ({
					recipeId: row!.id,
					dayOffset,
					title,
					notes: notes ?? null,
					position
				}))
			);
		}

		let readingCount = 0;
		for (const b of data.batches) {
			const start = addDays(today, b.start);
			const plannedEnd = addDays(start, b.duration);
			const started = b.status !== 'planned';
			const rackDay = b.rack ? addDays(start, b.rack[0]) : null;
			const packagedOn = b.packaged != null ? addDays(start, b.packaged) : null;
			const finishedOn =
				b.finished != null ? addDays(start, b.finished) : b.status === 'dumped' ? today : null;
			const finalVessel = b.rack ? vesselIds.get(b.rack[1])! : vesselIds.get(b.vessel)!;
			const occupiedFrom = rackDay ?? start;
			const occupiedUntil =
				b.status === 'packaged' || b.status === 'completed'
					? packagedOn!
					: b.status === 'dumped'
						? finishedOn!
						: plannedEnd;
			const recipe = b.recipe ? recipeIds.get(b.recipe) : undefined;

			const [row] = await tx
				.insert(batches)
				.values({
					userId,
					recipeId: recipe?.id ?? null,
					vesselId: finalVessel,
					name: b.name,
					kind: b.kind,
					status: b.status,
					volumeLiters: b.volume,
					plannedStart: start,
					startedOn: started ? start : null,
					packagedOn,
					finishedOn,
					occupiedFrom,
					occupiedUntil,
					og: b.og ?? null,
					targetFg: b.targetFg ?? null,
					targetPh: b.targetPh ?? null,
					tempMinC: b.tempMinC ?? null,
					tempMaxC: b.tempMaxC ?? null,
					notes: b.notes ?? null,
					createdAt: at(addDays(start, -5), 20, tz)
				})
				.returning({ id: batches.id });
			const batchId = row!.id;

			const steps = [...(recipe?.steps ?? []), ...(b.tasks ?? [])];
			if (steps.length) {
				await tx.insert(batchTasks).values(
					steps.map(([dayOffset, title, notes], position) => {
						const due = addDays(start, dayOffset);
						const done =
							started && due < today && (b.openFrom == null || due < addDays(today, -b.openFrom));
						return {
							batchId,
							dayOffset,
							title,
							notes: notes ?? null,
							position,
							doneAt: done ? at(due, 19, tz) : null
						};
					})
				);
			}

			const rs = (b.readings ?? [])
				.map(([day, hour, gravity, ph, temperatureC, note]) => ({
					batchId,
					takenAt: at(addDays(start, day), hour, tz),
					gravity,
					ph,
					temperatureC,
					note: note ?? null
				}))
				.filter((r) => r.takenAt <= now);
			if (rs.length) await tx.insert(readings).values(rs);
			readingCount += rs.length;

			const events: (typeof batchEvents.$inferInsert)[] = [
				{
					batchId,
					fromStatus: null,
					toStatus: 'planned',
					happenedOn: addDays(start, -5),
					toVesselId: vesselIds.get(b.vessel)!
				}
			];
			if (started)
				events.push({ batchId, fromStatus: 'planned', toStatus: 'fermenting', happenedOn: start });
			let last: BatchStatus = 'fermenting';
			if (b.rack) {
				events.push({
					batchId,
					fromStatus: 'fermenting',
					toStatus: 'conditioning',
					happenedOn: rackDay!,
					note: b.rack[2],
					fromVesselId: vesselIds.get(b.vessel)!,
					toVesselId: finalVessel
				});
				last = 'conditioning';
			}
			if (packagedOn) {
				events.push({ batchId, fromStatus: last, toStatus: 'packaged', happenedOn: packagedOn });
				last = 'packaged';
			}
			if (b.status === 'completed') {
				events.push({
					batchId,
					fromStatus: 'packaged',
					toStatus: 'completed',
					happenedOn: finishedOn!
				});
			}
			if (b.status === 'dumped') {
				events.push({
					batchId,
					fromStatus: last,
					toStatus: 'dumped',
					happenedOn: finishedOn!,
					note: b.dumpNote ?? null
				});
			}
			for (const e of events) await tx.insert(batchEvents).values(e);
		}
		return { batches: data.batches.length, readings: readingCount };
	});
}

export async function seedDemo(now: Date = new Date()) {
	await db()
		.delete(users)
		.where(
			inArray(
				users.email,
				DEMO_USERS.map((u) => u.email)
			)
		);
	const passwordHash = await hashPassword(DEMO_PASSWORD);
	const a = await seedUser(DEMO_USERS[0], ANA, passwordHash, now);
	const s = await seedUser(DEMO_USERS[1], SAM, passwordHash, now);
	return { users: 2, batches: a.batches + s.batches, readings: a.readings + s.readings };
}
