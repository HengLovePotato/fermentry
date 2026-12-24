import { api, query, requireUser } from '#lib/server/http.ts';
import { vesselBoard } from '#lib/server/services/vessels.ts';

/** The vessel board: `?from=YYYY-MM-DD&weeks=8` (defaults: a week ago, 8 weeks). */
export const GET = api(async (event) => vesselBoard(requireUser(event), query(event)));
