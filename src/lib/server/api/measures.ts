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
	apiRouter,
	fail,
	measureFor,
	noContent,
	parseBody,
	readJson,
	reply,
	resourceId,
	uniqueMeasureName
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

export const measureRoutes = apiRouter()
	.get('/measures', (c) =>
		reply(c, { measures: c.get('store').readGlobals().measures.definitions, palettes: PALETTES })
	)
	.post('/measures', async (c) => {
		const payload = parseBody(createMeasureSchema, await readJson(c));
		const measure: Measure = {
			id: payload.id ?? createResourceId(),
			name: payload.name,
			type: payload.type,
			palette: payload.palette ?? 'green'
		};
		let created = true;
		c.get('store').updateGlobals((data) => {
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
		return reply(c, measure, created ? 201 : 200);
	})
	.get('/measures/:id', (c) =>
		reply(c, measureFor(c.get('store').readGlobals(), resourceId(c.req.param('id'))))
	)
	.patch('/measures/:id', async (c) => {
		const payload = parseBody(patchMeasureSchema, await readJson(c));
		const id = resourceId(c.req.param('id'));
		let updated!: Measure;
		c.get('store').updateGlobals((data) => {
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
		return reply(c, updated);
	})
	.delete('/measures/:id', (c) => {
		const id = resourceId(c.req.param('id'));
		c.get('store').update((data) => ({ ...data, measures: removeMeasure(data.measures, id) }));
		return noContent(c);
	});
