import { api, requireUser } from '#lib/server/http.ts';
import { today } from '#lib/server/services/dashboard.ts';

export const GET = api(async (event) => today(requireUser(event)));
