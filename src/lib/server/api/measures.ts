import { isDeepStrictEqual } from 'node:util';
import * as v from 'valibot';
import {
	PALETTES,
	measureTypeSchema,
	paletteIdSchema,
	removeMeasure,
	type Measure
} from '../../measures';
import { createResourceId } from '../../resource-id';
import { resourceIdSchema, trimmedInputString } from '../../validation';
import {
	fail,
	measureFor,
	noContent,
	parseBody,
	reply,
	resourceId,
	uniqueMeasureName,
	type ApiContext,
	type ApiRoute
} from './shared';

const nameSchema = trimmedInputString(1, 80, 'Use a name of 1–80 characters.');

const createMeasureSchema = v.strictObject({
	id: v.optional(resourceIdSchema),
	name: nameSchema,
	type: measureTypeSchema,
	palette: v.optional(paletteIdSchema)
});

const patchMeasureSchema = v.strictObject({
	name: v.optional(nameSchema),
	palette: v.optional(paletteIdSchema)
});

function listMeasures({ store }: ApiContext) {
	return reply({ measures: store.readGlobals().measures.definitions, palettes: PALETTES });
}

function createMeasure({ store, body }: ApiContext) {
	const payload = parseBody(createMeasureSchema, body);
	const measure: Measure = {
		id: payload.id ?? createResourceId(),
		name: payload.name,
		type: payload.type,
		palette: payload.palette ?? 'green'
	};
	let created = true;
	store.updateGlobals((data) => {
		const existing = data.measures.definitions.find((item) => item.id === measure.id);
		if (existing) {
			if (!isDeepStrictEqual(existing, measure))
				fail(409, 'duplicate_id', 'A different measure already uses this ID.', 'id');
			created = false;
			return data;
		}
		uniqueMeasureName(data, measure);
		return {
			...data,
			measures: { ...data.measures, definitions: [...data.measures.definitions, measure] }
		};
	});
	return reply(measure, created ? 201 : 200);
}

function getMeasure({ store, params }: ApiContext) {
	return reply(measureFor(store.readGlobals(), resourceId(params.id)));
}

function updateMeasure({ store, body, params }: ApiContext) {
	const id = resourceId(params.id);
	const payload = parseBody(patchMeasureSchema, body);
	let updated!: Measure;
	store.updateGlobals((data) => {
		updated = {
			...measureFor(data, id),
			...(payload.name !== undefined ? { name: payload.name } : {}),
			...(payload.palette !== undefined ? { palette: payload.palette } : {})
		};
		uniqueMeasureName(data, updated);
		return {
			...data,
			measures: {
				...data.measures,
				definitions: data.measures.definitions.map((item) => (item.id === id ? updated : item))
			}
		};
	});
	return reply(updated);
}

function deleteMeasure({ store, params }: ApiContext) {
	const id = resourceId(params.id);
	store.update((data) => ({ ...data, measures: removeMeasure(data.measures, id) }));
	return noContent();
}

export const measureRoutes = [
	{ pattern: /^measures$/, methods: { GET: listMeasures, POST: createMeasure } },
	{
		pattern: /^measures\/(?<id>[^/]+)$/,
		methods: { GET: getMeasure, PATCH: updateMeasure, DELETE: deleteMeasure }
	}
] satisfies ApiRoute[];
