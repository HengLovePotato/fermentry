/**
 * The OpenAPI 3.1 description of /api/v1. Request bodies come straight from the Zod schemas the
 * handlers validate with, so the document can't drift from the validation rules; response shapes
 * are written out here. Served at /api/v1/openapi.json and exported to docs/openapi.yaml.
 */
import { z } from 'zod';
import { BATCH_KINDS, VESSEL_KINDS } from '#lib/domain/kinds.ts';
import { BATCH_STATUSES } from '#lib/domain/status.ts';
import {
	batchPatchSchema,
	batchSchema,
	loginSchema,
	passwordChangeSchema,
	profileSchema,
	readingSchema,
	recipeSchema,
	registerSchema,
	taskPatchSchema,
	taskSchema,
	transitionSchema,
	vesselPatchSchema,
	vesselSchema
} from '#lib/server/validation.ts';

type Json = Record<string, unknown>;

const FORMATS: Record<string, string> = {
	email: 'email',
	plannedStart: 'date',
	expectedEnd: 'date',
	dueOn: 'date',
	on: 'date',
	timeZone: 'iana-time-zone'
};

/** Zod → JSON Schema (input side), with formats the transforms hide and the $schema key removed. */
function body(schema: z.ZodType): Json {
	const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json;
	delete json.$schema;
	const walk = (node: unknown) => {
		if (!node || typeof node !== 'object') return;
		const props = (node as Json).properties as Record<string, Json> | undefined;
		if (props) {
			for (const [key, prop] of Object.entries(props)) {
				const format = FORMATS[key];
				if (format && prop.type === 'string') prop.format = format;
				if (format && Array.isArray(prop.anyOf)) {
					for (const option of prop.anyOf as Json[]) {
						if (option.type === 'string') option.format = format;
					}
				}
				walk(prop);
			}
		}
		walk((node as Json).items);
	};
	walk(json);
	return json;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const nullable = (type: string, extra: Json = {}) => ({ type: [type, 'null'], ...extra });
const date = { type: 'string', format: 'date' };
const dateTime = { type: 'string', format: 'date-time' };
const uuid = { type: 'string', format: 'uuid' };
const status = { type: 'string', enum: [...BATCH_STATUSES] };
const kind = { type: 'string', enum: [...BATCH_KINDS] };
const vesselKind = { type: 'string', enum: [...VESSEL_KINDS] };
const obj = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
	type: 'object',
	required,
	properties
});

const booking = obj(
	{
		batchId: uuid,
		name: { type: 'string' },
		kind,
		status,
		from: date,
		until: { ...date, description: 'Exclusive: the vessel is free again on this day.' },
		overrun: {
			type: 'boolean',
			description: 'A running batch past its booked end; `until` is stretched to tomorrow.'
		}
	},
	['batchId', 'name', 'kind', 'status', 'from', 'until']
);

const schemas: Record<string, Json> = {
	Error: obj({
		error: obj(
			{
				code: {
					type: 'string',
					enum: [
						'bad_request',
						'validation_failed',
						'unauthorized',
						'not_found',
						'conflict',
						'invalid_transition',
						'rate_limited'
					]
				},
				message: { type: 'string' },
				fields: {
					type: 'object',
					additionalProperties: { type: 'string' },
					description: 'One message per invalid field, keyed by path (e.g. `steps.0.title`).'
				},
				details: {
					type: 'object',
					description:
						'Extra facts. Booking conflicts carry `suggestedStart` (date) and `conflicts` (the clashing bookings).'
				}
			},
			['code', 'message']
		)
	}),
	User: obj({
		id: uuid,
		email: { type: 'string', format: 'email' },
		displayName: { type: 'string' },
		timeZone: { type: 'string', examples: ['Asia/Kuala_Lumpur'] },
		createdAt: dateTime
	}),
	Session: obj({
		user: ref('User'),
		token: { type: 'string', description: 'Send as `Authorization: Bearer <token>`.' },
		expiresAt: dateTime
	}),
	Booking: booking,
	Vessel: obj({
		id: uuid,
		name: { type: 'string' },
		kind: vesselKind,
		capacityLiters: { type: 'number' },
		notes: nullable('string'),
		archived: { type: 'boolean' },
		createdAt: dateTime,
		current: { oneOf: [ref('Booking'), { type: 'null' }], description: 'The batch in it today.' },
		next: {
			oneOf: [ref('Booking'), { type: 'null' }],
			description: 'The next booking after today.'
		},
		freeFrom: { ...date, description: 'First day the vessel is free (today when free now).' }
	}),
	VesselDetail: {
		allOf: [
			ref('Vessel'),
			obj({
				bookings: { type: 'array', items: ref('Booking') },
				freeWindows: {
					type: 'array',
					items: obj({
						from: date,
						until: nullable('string', { format: 'date' }),
						days: nullable('integer')
					})
				},
				history: { type: 'array', items: ref('Booking') }
			})
		]
	},
	Availability: obj({
		vesselId: uuid,
		from: date,
		until: date,
		free: { type: 'boolean' },
		conflicts: {
			type: 'array',
			items: obj({ batchId: uuid, name: { type: 'string' }, from: date, until: date })
		},
		nextFreeStart: date
	}),
	Board: obj({
		from: date,
		to: date,
		today: date,
		rows: {
			type: 'array',
			items: obj({
				vessel: obj({
					id: uuid,
					name: { type: 'string' },
					kind: vesselKind,
					capacityLiters: { type: 'number' }
				}),
				bars: { type: 'array', items: ref('Booking') }
			})
		}
	}),
	Step: obj({
		id: uuid,
		dayOffset: { type: 'integer' },
		title: { type: 'string' },
		notes: nullable('string')
	}),
	Recipe: obj({
		id: uuid,
		name: { type: 'string' },
		kind,
		style: nullable('string'),
		durationDays: { type: 'integer' },
		targetOg: nullable('number'),
		targetFg: nullable('number'),
		targetPh: nullable('number'),
		tempMinC: nullable('number'),
		tempMaxC: nullable('number'),
		notes: nullable('string'),
		stepCount: { type: 'integer' },
		batchCount: { type: 'integer' },
		createdAt: dateTime,
		updatedAt: dateTime
	}),
	RecipeDetail: { allOf: [ref('Recipe'), obj({ steps: { type: 'array', items: ref('Step') } })] },
	BatchSummary: obj({
		id: uuid,
		name: { type: 'string' },
		kind,
		status,
		vessel: obj({ id: uuid, name: { type: 'string' }, capacityLiters: { type: 'number' } }),
		recipe: { oneOf: [obj({ id: uuid, name: { type: 'string' } }), { type: 'null' }] },
		volumeLiters: { type: 'number' },
		plannedStart: date,
		startedOn: nullable('string', { format: 'date' }),
		packagedOn: nullable('string', { format: 'date' }),
		finishedOn: nullable('string', { format: 'date' }),
		booking: obj({ from: date, until: date }),
		og: nullable('number'),
		targetFg: nullable('number'),
		targetPh: nullable('number'),
		tempMinC: nullable('number'),
		tempMaxC: nullable('number'),
		notes: nullable('string'),
		day: nullable('integer', { description: 'Days since the start (0 on the start day).' }),
		createdAt: dateTime,
		updatedAt: dateTime
	}),
	Task: obj({
		id: uuid,
		dayOffset: { type: 'integer', description: 'Days from the start; day 0 is the start.' },
		dueOn: date,
		title: { type: 'string' },
		notes: nullable('string'),
		done: { type: 'boolean' },
		doneAt: nullable('string', { format: 'date-time' })
	}),
	Reading: obj({
		id: uuid,
		takenAt: dateTime,
		gravity: nullable('number', { description: 'Specific gravity, e.g. 1.050' }),
		ph: nullable('number'),
		temperatureC: nullable('number'),
		note: nullable('string')
	}),
	Event: obj({
		id: uuid,
		from: { oneOf: [status, { type: 'null' }] },
		to: status,
		on: date,
		note: nullable('string'),
		fromVessel: nullable('string'),
		toVessel: nullable('string'),
		at: dateTime
	}),
	Progress: obj({
		og: nullable('number'),
		currentGravity: nullable('number'),
		abv: nullable('number', { description: '(OG − current) × 131.25' }),
		attenuation: nullable('number'),
		gravityProgress: nullable('integer', { description: '0–100 toward the target FG' }),
		dropPerDay: nullable('number', { description: 'Gravity points per day' }),
		daysToTarget: nullable('integer', { description: 'Rough estimate at the current pace' }),
		stable: {
			type: 'boolean',
			description: 'Last three gravity readings within 0.001 over 48 hours'
		},
		latestPh: nullable('number'),
		phReached: { type: 'boolean' },
		latestTemperatureC: nullable('number'),
		temperatureAlerts: { type: 'integer' },
		readiness: {
			type: 'string',
			enum: [
				'no_readings',
				'fermenting',
				'slowing',
				'stable',
				'at_target',
				'ph_reached',
				'ph_falling'
			]
		},
		message: { type: 'string' }
	}),
	BatchDetail: {
		allOf: [
			ref('BatchSummary'),
			obj({
				tasks: { type: 'array', items: ref('Task') },
				readings: { type: 'array', items: ref('Reading') },
				events: { type: 'array', items: ref('Event') },
				progress: ref('Progress'),
				allowedTransitions: { type: 'array', items: status },
				warnings: { type: 'array', items: { type: 'string' } }
			})
		]
	},
	Today: obj({
		today: date,
		agenda: obj({
			overdue: { type: 'array', items: { type: 'object' } },
			today: { type: 'array', items: { type: 'object' } },
			upcoming: { type: 'array', items: { type: 'object' } }
		}),
		active: { type: 'array', items: { type: 'object' } },
		starts: { type: 'array', items: { type: 'object' } },
		overruns: { type: 'array', items: { type: 'object' } },
		vessels: obj({
			total: { type: 'integer' },
			inUse: { type: 'integer' },
			free: { type: 'integer' }
		}),
		packagedCount: { type: 'integer' }
	})
};

const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const ok = (schema: unknown, description = 'OK') => ({ description, ...json(schema) });
const requestBody = (schema: z.ZodType) => ({ required: true, ...json(body(schema)) });
const err = (description: string) => ({ description, ...json(ref('Error')) });
const noContent = { description: 'No content' };
const authErrors = { '401': err('Not signed in') };
const notFound = { '404': err('Not found (or not yours)') };
const validation = { '422': err('Validation failed') };
const conflictErr = { '409': err('Conflict (e.g. vessel already booked)') };
const idParam = [{ name: 'id', in: 'path', required: true, schema: uuid }];
const list = (name: string) => ({ type: 'array', items: ref(name) });

/** Adds the path parameter to every operation of templated paths. */
function withIds(paths: Record<string, Record<string, Json>>) {
	for (const [path, ops] of Object.entries(paths)) {
		if (!path.includes('{id}')) continue;
		for (const op of Object.values(ops))
			op.parameters = [...idParam, ...((op.parameters as unknown[]) ?? [])];
	}
	return paths;
}

export function buildOpenApi() {
	return {
		openapi: '3.1.0',
		info: {
			title: 'Fermentry API',
			version: '0.1.0',
			description:
				'Fermentation batches, vessel bookings, step schedules and readings. Authenticate with the bearer token from /auth/login or /auth/register (the web app uses an httpOnly cookie instead). Errors share one shape: `{ "error": { "code", "message", "fields"?, "details"? } }`.',
			license: { name: 'MIT', identifier: 'MIT' }
		},
		servers: [{ url: '/api/v1' }],
		security: [{ bearerAuth: [] }, { cookieAuth: [] }],
		tags: [
			{ name: 'auth' },
			{ name: 'vessels' },
			{ name: 'recipes' },
			{ name: 'batches' },
			{ name: 'readings' },
			{ name: 'tasks' },
			{ name: 'planning' },
			{ name: 'meta' }
		],
		paths: withIds({
			'/auth/register': {
				post: {
					tags: ['auth'],
					summary: 'Create an account and a session',
					security: [],
					requestBody: requestBody(registerSchema),
					responses: {
						'201': ok(ref('Session'), 'Created'),
						'409': err('Email taken'),
						...validation,
						'429': err('Too many attempts')
					}
				}
			},
			'/auth/login': {
				post: {
					tags: ['auth'],
					summary: 'Sign in',
					security: [],
					requestBody: requestBody(loginSchema),
					responses: {
						'200': ok(ref('Session')),
						'401': err('Wrong email or password'),
						...validation,
						'429': err('Too many attempts')
					}
				}
			},
			'/auth/logout': {
				post: { tags: ['auth'], summary: 'End this session', responses: { '204': noContent } }
			},
			'/auth/me': {
				get: {
					tags: ['auth'],
					summary: 'The signed-in user',
					responses: { '200': ok(ref('User')), ...authErrors }
				},
				patch: {
					tags: ['auth'],
					summary: 'Update name or time zone',
					requestBody: requestBody(profileSchema),
					responses: { '200': ok(ref('User')), ...authErrors, ...validation }
				},
				delete: {
					tags: ['auth'],
					summary: 'Delete the account and all its data',
					requestBody: requestBody(z.object({ password: z.string() })),
					responses: { '204': noContent, ...authErrors, ...validation }
				}
			},
			'/auth/password': {
				post: {
					tags: ['auth'],
					summary: 'Change the password (signs out other sessions)',
					requestBody: requestBody(passwordChangeSchema),
					responses: { '204': noContent, ...authErrors, ...validation }
				}
			},
			'/vessels': {
				get: {
					tags: ['vessels'],
					summary: 'List vessels',
					parameters: [
						{
							name: 'archived',
							in: 'query',
							schema: { type: 'boolean' },
							description: 'List archived vessels instead'
						}
					],
					responses: { '200': ok(list('Vessel')), ...authErrors }
				},
				post: {
					tags: ['vessels'],
					summary: 'Add a vessel',
					requestBody: requestBody(vesselSchema),
					responses: {
						'201': ok(ref('Vessel'), 'Created'),
						'409': err('Name taken'),
						...authErrors,
						...validation
					}
				}
			},
			'/vessels/{id}': {
				get: {
					tags: ['vessels'],
					summary: 'A vessel with bookings, free windows and history',
					responses: { '200': ok(ref('VesselDetail')), ...authErrors, ...notFound }
				},
				patch: {
					tags: ['vessels'],
					summary: 'Edit, archive (`archived: true`) or restore a vessel',
					requestBody: requestBody(vesselPatchSchema),
					responses: {
						'200': ok(ref('Vessel')),
						...authErrors,
						...notFound,
						...conflictErr,
						...validation
					}
				},
				delete: {
					tags: ['vessels'],
					summary: 'Delete a vessel that never held a batch',
					responses: {
						'204': noContent,
						...authErrors,
						...notFound,
						'409': err('Has batch history: archive instead')
					}
				}
			},
			'/vessels/{id}/availability': {
				get: {
					tags: ['vessels'],
					summary: 'Is the vessel free for a stretch of days, and when is it next free?',
					parameters: [
						{ name: 'from', in: 'query', schema: date, description: 'Defaults to today' },
						{
							name: 'days',
							in: 'query',
							schema: { type: 'integer', minimum: 1, maximum: 730, default: 14 }
						}
					],
					responses: { '200': ok(ref('Availability')), ...authErrors, ...notFound, ...validation }
				}
			},
			'/board': {
				get: {
					tags: ['planning'],
					summary: 'The vessel board: every active vessel with the bookings in a window',
					parameters: [
						{ name: 'from', in: 'query', schema: date, description: 'Defaults to a week ago' },
						{
							name: 'weeks',
							in: 'query',
							schema: { type: 'integer', minimum: 2, maximum: 26, default: 8 }
						}
					],
					responses: { '200': ok(ref('Board')), ...authErrors, ...validation }
				}
			},
			'/recipes': {
				get: {
					tags: ['recipes'],
					summary: 'List recipes',
					responses: { '200': ok(list('Recipe')), ...authErrors }
				},
				post: {
					tags: ['recipes'],
					summary: 'Create a recipe with its step schedule',
					requestBody: requestBody(recipeSchema),
					responses: { '201': ok(ref('RecipeDetail'), 'Created'), ...authErrors, ...validation }
				}
			},
			'/recipes/{id}': {
				get: {
					tags: ['recipes'],
					summary: 'A recipe with steps',
					responses: { '200': ok(ref('RecipeDetail')), ...authErrors, ...notFound }
				},
				put: {
					tags: ['recipes'],
					summary: 'Replace a recipe and its steps (batches keep their copies)',
					requestBody: requestBody(recipeSchema),
					responses: { '200': ok(ref('RecipeDetail')), ...authErrors, ...notFound, ...validation }
				},
				delete: {
					tags: ['recipes'],
					summary: 'Delete a recipe',
					responses: { '204': noContent, ...authErrors, ...notFound }
				}
			},
			'/batches': {
				get: {
					tags: ['batches'],
					summary: 'List batches',
					parameters: [
						{
							name: 'view',
							in: 'query',
							schema: {
								type: 'string',
								enum: ['active', 'planned', 'finished', 'all'],
								default: 'active'
							}
						}
					],
					responses: { '200': ok(list('BatchSummary')), ...authErrors, ...validation }
				},
				post: {
					tags: ['batches'],
					summary: 'Plan a batch: books the vessel and copies the recipe’s steps',
					requestBody: requestBody(batchSchema),
					responses: {
						'201': ok(ref('BatchDetail'), 'Created'),
						...authErrors,
						'409': err('Vessel booked; see details.suggestedStart'),
						...validation
					}
				}
			},
			'/batches/{id}': {
				get: {
					tags: ['batches'],
					summary: 'A batch with tasks, readings, timeline, progress and warnings',
					responses: { '200': ok(ref('BatchDetail')), ...authErrors, ...notFound }
				},
				patch: {
					tags: ['batches'],
					summary: 'Edit a batch; move a planned one, or change when the vessel is free again',
					requestBody: requestBody(batchPatchSchema),
					responses: {
						'200': ok(ref('BatchDetail')),
						...authErrors,
						...notFound,
						...conflictErr,
						...validation
					}
				},
				delete: {
					tags: ['batches'],
					summary: 'Delete a batch and its data',
					responses: { '204': noContent, ...authErrors, ...notFound }
				}
			},
			'/batches/{id}/transitions': {
				post: {
					tags: ['batches'],
					summary: 'Move a batch through its lifecycle',
					description:
						'planned → fermenting → (conditioning) → packaged → completed; fermenting/conditioning → dumped (needs a note). Conditioning may rack into another vessel (`vesselId`). Packaging a gravity-tracked batch needs a gravity reading.',
					requestBody: requestBody(transitionSchema),
					responses: {
						'200': ok(ref('BatchDetail')),
						...authErrors,
						...notFound,
						'409': err('Not allowed from this status, or the vessel is booked'),
						...validation
					}
				}
			},
			'/batches/{id}/readings': {
				get: {
					tags: ['readings'],
					summary: 'Readings, oldest first',
					responses: { '200': ok(list('Reading')), ...authErrors, ...notFound }
				},
				post: {
					tags: ['readings'],
					summary: 'Log a reading (`takenAt` may be local wall-clock time in your zone)',
					requestBody: requestBody(readingSchema),
					responses: {
						'201': ok(ref('Reading'), 'Created'),
						...authErrors,
						...notFound,
						'409': err('Batch finished'),
						...validation
					}
				}
			},
			'/readings/{id}': {
				delete: {
					tags: ['readings'],
					summary: 'Delete a reading',
					responses: { '204': noContent, ...authErrors, ...notFound }
				}
			},
			'/batches/{id}/tasks': {
				post: {
					tags: ['tasks'],
					summary: 'Add a step by `dayOffset` or `dueOn`',
					requestBody: requestBody(taskSchema),
					responses: {
						'201': ok(ref('Task'), 'Created'),
						...authErrors,
						...notFound,
						...validation
					}
				}
			},
			'/tasks/{id}': {
				patch: {
					tags: ['tasks'],
					summary: 'Edit a step or tick it off (`done`)',
					requestBody: requestBody(taskPatchSchema),
					responses: { '200': ok(ref('Task')), ...authErrors, ...notFound, ...validation }
				},
				delete: {
					tags: ['tasks'],
					summary: 'Delete a step',
					responses: { '204': noContent, ...authErrors, ...notFound }
				}
			},
			'/today': {
				get: {
					tags: ['planning'],
					summary: 'Agenda, active batches, upcoming starts and overruns',
					responses: { '200': ok(ref('Today')), ...authErrors }
				}
			},
			'/health': {
				get: {
					tags: ['meta'],
					summary: 'Liveness and database check',
					security: [],
					responses: {
						'200': ok({ type: 'object' }),
						'503': { description: 'Database unreachable' }
					}
				}
			},
			'/openapi.json': {
				get: {
					tags: ['meta'],
					summary: 'This document',
					security: [],
					responses: { '200': ok({ type: 'object' }) }
				}
			}
		}),
		components: {
			securitySchemes: {
				bearerAuth: { type: 'http', scheme: 'bearer' },
				cookieAuth: { type: 'apiKey', in: 'cookie', name: 'fermentry_session' }
			},
			schemas
		}
	};
}
