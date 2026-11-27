import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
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
import { paletteIdSchema } from '../../measures';
import { removeNestedEntry, upsertById } from '../../records';
import { dateKeySchema, trimmedInputString } from '../../validation';
import { currentEraDay } from '../era-day';
import {
	dayKey,
	findOr404,
	invalid,
	noContent,
	parseBody,
	reply,
	resourceId,
	type ApiContext,
	type ApiRoute
} from './shared';

const eraInputSchema = v.strictObject({
	name: trimmedInputString(1, ERA_NAME_LIMIT, `Use 1–${ERA_NAME_LIMIT} characters.`),
	description: trimmedInputString(0, ERA_DESCRIPTION_LIMIT, `Use up to ${ERA_DESCRIPTION_LIMIT} characters.`),
	archived: v.boolean(),
	linkedValue: eraSchema.entries.linkedValue,
	palette: v.optional(v.nullable(paletteIdSchema)),
	active: v.optional(v.boolean('Use true or false.'))
});
const eraPatchSchema = v.partial(eraInputSchema);

const patchMarksSchema = v.strictObject({
	mark: v.optional(v.array(dateKeySchema, 'Use a list of calendar dates.')),
	unmark: v.optional(v.array(dateKeySchema, 'Use a list of calendar dates.'))
});

const findEra = (data: CalendarData, id: string) =>
	findOr404(data.eras, id, 'era_not_found', 'Unknown era.');

function saveEra({ store, params, body, method }: ApiContext) {
	const id = resourceId(params.id);
	const payload = parseBody(method === 'PUT' ? eraInputSchema : eraPatchSchema, body);
	const { active, palette, ...fields } = payload;
	const next = store.update((data) => {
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
			...(nextPalette !== undefined ? { palette: nextPalette } : {}),
			...(autoMarkedThrough !== undefined ? { autoMarkedThrough } : {})
		};
		if (nextPalette === undefined) delete candidate.palette;
		if (autoMarkedThrough === undefined) delete candidate.autoMarkedThrough;
		const era: Era = v.parse(eraSchema, candidate);
		return {
			...data,
			eras: upsertById(data.eras, era)
		};
	});
	return reply(findEra(next, id));
}

function deleteEra({ store, params }: ApiContext) {
	const id = resourceId(params.id);
	store.update((data) => ({
		...data,
		eras: data.eras.filter((era) => era.id !== id),
		eraDays: removeNestedEntry(data.eraDays, id)
	}));
	return noContent();
}

function patchMarks({ store, params, body }: ApiContext) {
	const id = resourceId(params.id);
	const { mark = [], unmark = [] } = parseBody(patchMarksSchema, body);
	const marking = new Set(mark);
	if (unmark.some((date) => marking.has(date)))
		invalid('A date can only be marked or unmarked in one request.', 'unmark');
	store.update((data) => {
		findEra(data, id);
		return { ...data, eraDays: setEraMarks(data.eraDays, id, mark, unmark) };
	});
	return noContent();
}

function updateValue({ store, params, body, method }: ApiContext) {
	const id = resourceId(params.id);
	const date = dayKey(params.date);
	const kind = params.kind;
	if (!isEraValueKind(kind)) invalid('Choose boolean, number, or hours.', 'kind');
	let value = null;
	if (method === 'PUT') {
		const input = parseBody(v.strictObject({ value: v.unknown() }), body).value;
		if (!isEraValue(kind, input)) invalid('Enter a valid linked value.', 'value');
		value = input;
	}
	store.update((data) => {
		findEra(data, id);
		return { ...data, eraDays: setEraValue(data.eraDays, date, id, kind, value) };
	});
	return noContent();
}

export const eraRoutes = [
	{ pattern: /^eras$/, methods: { GET: ({ store }) => reply({ eras: store.read().eras }) } },
	{
		pattern: /^eras\/(?<id>[^/]+)$/,
		methods: {
			GET: ({ store, params }) => {
				const data = store.read();
				const id = resourceId(params.id);
				const era = findEra(data, id);
				const days = Object.fromEntries(
					Object.entries(data.eraDays).flatMap(([date, entries]) =>
						entries[id] ? [[date, entries[id]]] : []
					)
				);
				return reply({ ...era, days });
			},
			PUT: saveEra,
			PATCH: saveEra,
			DELETE: deleteEra
		}
	},
	{ pattern: /^eras\/(?<id>[^/]+)\/days$/, methods: { PATCH: patchMarks } },
	{
		pattern: /^days\/(?<date>[^/]+)\/eras\/(?<id>[^/]+)\/values\/(?<kind>[^/]+)$/,
		methods: { PUT: updateValue, DELETE: updateValue }
	}
] satisfies ApiRoute[];
