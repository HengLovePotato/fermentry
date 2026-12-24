import { api, idParam, noContent, readJson, requireUser } from '#lib/server/http.ts';
import { deleteVessel, getVessel, updateVessel } from '#lib/server/services/vessels.ts';

export const GET = api(async (event) => getVessel(requireUser(event), idParam(event, 'Vessel')));

export const PATCH = api(async (event) =>
	updateVessel(requireUser(event), idParam(event, 'Vessel'), await readJson(event))
);

export const DELETE = api(async (event) => {
	await deleteVessel(requireUser(event), idParam(event, 'Vessel'));
	return noContent();
});
