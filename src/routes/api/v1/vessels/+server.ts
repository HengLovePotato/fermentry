import { api, created, readJson, requireUser } from '#lib/server/http.ts';
import { createVessel, listVessels } from '#lib/server/services/vessels.ts';

/** List vessels. `?archived=true` lists archived ones instead. */
export const GET = api(async (event) =>
	listVessels(requireUser(event), { archived: event.url.searchParams.get('archived') === 'true' })
);

export const POST = api(async (event) => {
	const vessel = await createVessel(requireUser(event), await readJson(event));
	return created(vessel, `/api/v1/vessels/${vessel.id}`);
});
