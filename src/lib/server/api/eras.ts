import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import { eraIconSchema } from '../../era-icons';
import {
	ERA_DESCRIPTION_LIMIT,
	ERA_NAME_LIMIT,
	clearEraFocus,
	eraSchema,
	isEraValue,
	isEraValueKind,
	setEraMarks,
	setEraValue,
	type Era
} from '../../eras';
import { eraColorSchema } from '../../measures';
import { removeNestedEntry, upsertById } from '../../records';
import { dateKeySchema, trimmedInputString } from '../../validation';
import { currentEraDay } from '../era-day';
import {
	apiRouter,
	dayKey,
	findOr404,
	invalid,
	noContent,
	parseBody,
	readJson,
	reply,
	resourceId,
	type ApiContext
} from './shared';

const eraInputSchema = v.strictObject({
	name: trimmedInputString(1, ERA_NAME_LIMIT, `Use 1–${ERA_NAME_LIMIT} characters.`),
	description: trimmedInputString(
		0,
		ERA_DESCRIPTION_LIMIT,
		`Use up to ${ERA_DESCRIPTION_LIMIT} characters.`
	),
	archived: v.boolean(),
	linkedValue: eraSchema.entries.linkedValue,
	icon: v.optional(v.nullable(eraIconSchema)),
	stampStyle: v.optional(v.nullable(eraSchema.entries.stampStyle.wrapped)),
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
const eraPatchSchema = v.partial(eraInputSchema);

const patchMarksSchema = v.strictObject({
	mark: v.optional(v.array(dateKeySchema, 'Use a list of calendar dates.')),
	unmark: v.optional(v.array(dateKeySchema, 'Use a list of calendar dates.'))
});

const findEra = (data: CalendarData, id: string) =>
	findOr404(data.eras, id, 'era_not_found', 'Unknown era.');

async function saveEra(c: ApiContext) {
	const body = await readJson(c);
	const method = c.req.method;
	const id = resourceId(c.req.param('id'));
	const payload = parseBody(method === 'PUT' ? eraInputSchema : eraPatchSchema, body);
	const { active, palette, icon, stampStyle, ...fields } = payload;
	const next = c.get('store').updateGlobals((data) => {
		const previous =
			method === 'PATCH' ? findEra(data, id) : data.eras.find((item) => item.id === id);
		const archived = fields.archived ?? previous?.archived ?? false;
		const autoMarkedThrough =
			archived || active === false
				? undefined
				: (previous?.autoMarkedThrough ?? (active ? currentEraDay().date : undefined));
		const nextPalette = palette === undefined ? previous?.palette : (palette ?? undefined);
		const candidate = {
			...previous,
			...fields,
			id,
			archived,
			...(icon != null ? { icon } : {}),
			...(stampStyle != null ? { stampStyle } : {}),
			...(nextPalette !== undefined ? { palette: nextPalette } : {}),
			...(autoMarkedThrough !== undefined ? { autoMarkedThrough } : {})
		};
		if (icon === null) delete candidate.icon;
		if (stampStyle === null) delete candidate.stampStyle;
		if (nextPalette === undefined) delete candidate.palette;
		if (autoMarkedThrough === undefined) delete candidate.autoMarkedThrough;
		const era: Era = v.parse(eraSchema, candidate);
		return {
			...data,
			eras: upsertById(data.eras, era)
		};
	});
	return reply(c, findEra(next, id));
}

function updateFocus(c: ApiContext) {
	const id = resourceId(c.req.param('id'));
	const focused = c.req.method === 'PUT';
	c.get('store').updateGlobals((data) => {
		if (focused) findEra(data, id);
		return { ...data, focusedEraId: focused ? id : clearEraFocus(data.focusedEraId, id) };
	});
	return noContent(c);
}

async function updateValue(c: ApiContext) {
	const body = c.req.method === 'PUT' ? await readJson(c) : undefined;
	const id = resourceId(c.req.param('id'));
	const date = dayKey(c.req.param('date'));
	const kind = c.req.param('kind');
	if (!isEraValueKind(kind)) invalid('Choose boolean, number, or hours.', 'kind');
	let value = null;
	if (body !== undefined) {
		const input = parseBody(v.strictObject({ value: v.unknown() }), body).value;
		if (!isEraValue(kind, input)) invalid('Enter a valid linked value.', 'value');
		value = input;
	}
	c.get('store').updateDay(date, (data) => {
		findEra(data, id);
		return { ...data, eraDays: setEraValue(data.eraDays, date, id, kind, value) };
	});
	return noContent(c);
}

export const eraRoutes = apiRouter()
	.get('/eras', (c) => reply(c, { eras: c.get('store').readGlobals().eras }))
	.get('/eras/:id', (c) => {
		const store = c.get('store');
		const id = resourceId(c.req.param('id'));
		const era = findEra(store.readGlobals(), id);
		const days = Object.fromEntries(
			store.readEraHistory(id, null, -1).map(({ date, entry }) => [date, entry])
		);
		return reply(c, { ...era, days });
	})
	.put('/eras/:id', saveEra)
	.patch('/eras/:id', saveEra)
	.put('/eras/:id/focus', updateFocus)
	.delete('/eras/:id/focus', updateFocus)
	.delete('/eras/:id', (c) => {
		const id = resourceId(c.req.param('id'));
		c.get('store').update((data) => ({
			...data,
			eras: data.eras.filter((era) => era.id !== id),
			focusedEraId: clearEraFocus(data.focusedEraId, id),
			eraDays: removeNestedEntry(data.eraDays, id)
		}));
		return noContent(c);
	})
	.patch('/eras/:id/days', async (c) => {
		const { mark = [], unmark = [] } = parseBody(patchMarksSchema, await readJson(c));
		const id = resourceId(c.req.param('id'));
		const marking = new Set(mark);
		if (unmark.some((date) => marking.has(date)))
			invalid('A date can only be marked or unmarked in one request.', 'unmark');
		c.get('store').updateEraMarks([...mark, ...unmark], (data) => {
			findEra(data, id);
			return { ...data, eraDays: setEraMarks(data.eraDays, id, mark, unmark) };
		});
		return noContent(c);
	})
	.put('/days/:date/eras/:id/values/:kind', updateValue)
	.delete('/days/:date/eras/:id/values/:kind', updateValue);
