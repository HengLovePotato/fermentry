/** Keeps docs/openapi.yaml honest: every route handler is documented, and nothing else is. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { buildOpenApi } from '#lib/server/openapi.ts';

const ROOT = path.resolve('src/routes/api/v1');

function routes(dir = ROOT): { path: string; methods: string[] }[] {
	const out: { path: string; methods: string[] }[] = [];
	for (const name of readdirSync(dir)) {
		const full = path.join(dir, name);
		if (statSync(full).isDirectory()) out.push(...routes(full));
		else if (name === '+server.ts') {
			const source = readFileSync(full, 'utf8');
			const methods = [...source.matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) =>
				m[1]!.toLowerCase()
			);
			const route =
				'/' +
				path
					.relative(ROOT, dir)
					.split(path.sep)
					.join('/')
					.replace(/\[(\w+)\]/g, '{$1}');
			out.push({ path: route, methods: methods.sort() });
		}
	}
	return out;
}

describe('OpenAPI document', () => {
	const doc = buildOpenApi();

	it('documents exactly the implemented routes and methods', () => {
		const implemented = Object.fromEntries(routes().map((r) => [r.path, r.methods]));
		const documented = Object.fromEntries(
			Object.entries(doc.paths).map(([p, ops]) => [p, Object.keys(ops).sort()])
		);
		expect(documented).toEqual(implemented);
	});

	it('resolves every $ref', () => {
		const text = JSON.stringify(doc);
		for (const [, name] of text.matchAll(/"#\/components\/schemas\/(\w+)"/g)) {
			expect(doc.components.schemas, name).toHaveProperty(name!);
		}
	});

	it('derives request bodies from the validation schemas', () => {
		type Op = {
			requestBody: { content: { 'application/json': { schema: unknown } } };
			parameters: { name: string }[];
		};
		const paths = doc.paths as unknown as Record<string, Record<string, Op>>;
		const create = paths['/batches']!.post!.requestBody.content['application/json'].schema as {
			required: string[];
			properties: Record<string, { format?: string }>;
		};
		expect(create.required).toEqual(
			expect.arrayContaining(['name', 'vesselId', 'volumeLiters', 'plannedStart'])
		);
		expect(create.properties.plannedStart!.format).toBe('date');
		const params = (doc.paths['/batches/{id}'].get as { parameters: { name: string }[] })
			.parameters;
		expect(params.map((p) => p.name)).toEqual(['id']);
	});
});
