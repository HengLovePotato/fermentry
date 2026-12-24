import { api, idParam, query, requireUser } from '#lib/server/http.ts';
import { vesselAvailability } from '#lib/server/services/vessels.ts';

/** `?from=YYYY-MM-DD&days=14`: is the vessel free for that long, and when is it next free? */
export const GET = api(async (event) =>
	vesselAvailability(requireUser(event), idParam(event, 'Vessel'), query(event))
);
