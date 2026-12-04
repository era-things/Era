import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import {
	LOCATION_DESCRIPTION_LIMIT,
	LOCATION_NAME_LIMIT,
	clearActiveLocation,
	locationSchema,
	locationStays,
	removeLocationFromDays,
	setLocationDays,
	type Location
} from '../../locations';
import { eraColorSchema } from '../../measures';
import { upsertById } from '../../records';
import { dateKeySchema, resourceIdSchema, trimmedInputString } from '../../validation';
import { currentEraDay } from '../era-day';
import {
	apiRouter,
	findOr404,
	noContent,
	parseBody,
	readJson,
	reply,
	resourceId,
	type ApiContext
} from './shared';

const locationInputSchema = v.strictObject({
	name: trimmedInputString(1, LOCATION_NAME_LIMIT, `Use 1–${LOCATION_NAME_LIMIT} characters.`),
	description: trimmedInputString(
		0,
		LOCATION_DESCRIPTION_LIMIT,
		`Use up to ${LOCATION_DESCRIPTION_LIMIT} characters.`
	),
	archived: v.boolean(),
	palette: v.optional(
		v.nullable(
			v.pipe(
				v.string('Choose a palette or valid #rrggbb hex color.'),
				v.transform((value) => value.trim().toLowerCase()),
				eraColorSchema
			)
		)
	),
	active: v.optional(v.boolean('Use true or false.'))
});
const locationPatchSchema = v.partial(locationInputSchema);

const patchDaysSchema = v.strictObject({
	locationId: v.nullable(resourceIdSchema),
	dates: v.array(dateKeySchema, 'Use a list of calendar dates.')
});

const findLocation = (data: CalendarData, id: string) =>
	findOr404(data.locations, id, 'location_not_found', 'Unknown location.');

async function saveLocation(c: ApiContext) {
	const body = await readJson(c);
	const method = c.req.method;
	const id = resourceId(c.req.param('id'));
	const payload = parseBody(method === 'PUT' ? locationInputSchema : locationPatchSchema, body);
	const { active, palette, ...fields } = payload;
	const today = currentEraDay().date;
	const store = c.get('store');
	const next = store.updateLocationDays(active ? [today] : [], (data) => {
		const previous =
			method === 'PATCH' ? findLocation(data, id) : data.locations.find((item) => item.id === id);
		const archived = fields.archived ?? previous?.archived ?? false;
		const autoMarkedThrough =
			archived || active === false
				? undefined
				: (active ? today : previous?.autoMarkedThrough);
		const nextPalette = palette === undefined ? previous?.palette : (palette ?? undefined);
		const candidate = {
			...previous,
			...fields,
			id,
			archived,
			...(nextPalette !== undefined ? { palette: nextPalette } : {}),
			...(autoMarkedThrough !== undefined ? { autoMarkedThrough } : {})
		};
		if (nextPalette === undefined) delete candidate.palette;
		if (autoMarkedThrough === undefined) delete candidate.autoMarkedThrough;
		const location: Location = v.parse(locationSchema, candidate);
		const baseLocations = active ? clearActiveLocation(data.locations, id) : data.locations;
		return {
			...data,
			locations: upsertById(baseLocations, location),
			locationDays: active ? setLocationDays(data.locationDays, id, [today]) : data.locationDays
		};
	});
	return reply(c, findLocation(next, id));
}

export const locationRoutes = apiRouter()
	.get('/locations', (c) => reply(c, { locations: c.get('store').readGlobals().locations }))
	.patch('/locations/days', async (c) => {
		const { locationId, dates } = parseBody(patchDaysSchema, await readJson(c));
		const today = currentEraDay().date;
		c.get('store').updateLocationDays([...dates, today], (data) => {
			if (locationId !== null) findLocation(data, locationId);
			const locationDays = setLocationDays(data.locationDays, locationId, dates);
			const todayOwner = locationDays[today];
			const locations =
				dates.includes(today)
					? clearActiveLocation(data.locations, todayOwner)
					: data.locations;
			return { ...data, locations, locationDays };
		});
		return noContent(c);
	})
	.get('/locations/:id', (c) => {
		const store = c.get('store');
		const id = resourceId(c.req.param('id'));
		const location = findLocation(store.readGlobals(), id);
		const stays = locationStays(store.readLocationDays(), id);
		return reply(c, { ...location, stays });
	})
	.put('/locations/:id', saveLocation)
	.patch('/locations/:id', saveLocation)
	.delete('/locations/:id', (c) => {
		const id = resourceId(c.req.param('id'));
		c.get('store').update((data) => ({
			...data,
			locations: data.locations.filter((item) => item.id !== id),
			locationDays: removeLocationFromDays(data.locationDays, id)
		}));
		return noContent(c);
	});
