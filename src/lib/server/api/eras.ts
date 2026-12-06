import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import { eraIconSchema } from '../../era-icons';
import {
	ERA_DESCRIPTION_LIMIT,
	ERA_NAME_LIMIT,
	eraSchema,
	isEraValue,
	isEraValueKind,
	setEraMarks,
	setEraValue,
	type Era
} from '../../eras';
import { upsertById } from '../../records';
import { dateKeySchema } from '../../validation';
import { currentEraDay } from '../era-day';
import { buildDatedEntityCandidate, datedEntitySchemas } from './dated-entity';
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

const { put: eraInputSchema, patch: eraPatchSchema } = datedEntitySchemas(
	ERA_NAME_LIMIT,
	ERA_DESCRIPTION_LIMIT,
	{
		linkedValue: eraSchema.entries.linkedValue,
		icon: v.optional(v.nullable(eraIconSchema))
	}
);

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
	const { active, palette, icon, ...fields } = payload;
	const next = c.get('store').updateGlobals((data) => {
		const previous =
			method === 'PATCH' ? findEra(data, id) : data.eras.find((item) => item.id === id);
		const archived = fields.archived ?? previous?.archived ?? false;
		const autoMarkedThrough =
			archived || active === false
				? undefined
				: (previous?.autoMarkedThrough ?? (active ? currentEraDay().date : undefined));
		const era: Era = v.parse(
			eraSchema,
			buildDatedEntityCandidate({
				id,
				previous,
				archived,
				autoMarkedThrough,
				palette,
				fields,
				clearable: { icon }
			})
		);
		return { ...data, eras: upsertById(data.eras, era) };
	});
	return reply(c, findEra(next, id));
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
			store.readEraHistory(id).map(({ date, entry }) => [date, entry])
		);
		return reply(c, { ...era, days });
	})
	.put('/eras/:id', saveEra)
	.patch('/eras/:id', saveEra)
	.delete('/eras/:id', (c) => {
		c.get('store').deleteEra(resourceId(c.req.param('id')));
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
