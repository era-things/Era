import * as v from 'valibot';
import type { CalendarData } from '../../data-export';
import {
	BACKDROP_DESCRIPTION_LIMIT,
	BACKDROP_NAME_LIMIT,
	clearActiveBackdrop,
	backdropSchema,
	backdropStays,
	setBackdropDays,
	type Backdrop
} from '../../backdrops';
import { upsertById } from '../../records';
import { dateKeySchema, resourceIdSchema } from '../../validation';
import { currentEraDay } from '../era-day';
import { buildDatedEntityCandidate, datedEntitySchemas } from './dated-entity';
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

const { put: backdropInputSchema, patch: backdropPatchSchema } = datedEntitySchemas(
	BACKDROP_NAME_LIMIT,
	BACKDROP_DESCRIPTION_LIMIT,
	{}
);

const patchDaysSchema = v.strictObject({
	backdropId: v.nullable(resourceIdSchema),
	dates: v.array(dateKeySchema, 'Use a list of calendar dates.')
});

const findBackdrop = (data: CalendarData, id: string) =>
	findOr404(data.backdrops, id, 'backdrop_not_found', 'Unknown backdrop.');

async function saveBackdrop(c: ApiContext) {
	const body = await readJson(c);
	const method = c.req.method;
	const id = resourceId(c.req.param('id'));
	const payload = parseBody(method === 'PUT' ? backdropInputSchema : backdropPatchSchema, body);
	const { active, palette, ...fields } = payload;
	const today = currentEraDay().date;
	const store = c.get('store');
	const next = store.updateBackdropDays(active ? [today] : [], (data) => {
		const previous =
			method === 'PATCH' ? findBackdrop(data, id) : data.backdrops.find((item) => item.id === id);
		const archived = fields.archived ?? previous?.archived ?? false;
		const autoMarkedThrough =
			archived || active === false
				? undefined
				: (active ? today : previous?.autoMarkedThrough);
		const backdrop: Backdrop = v.parse(
			backdropSchema,
			buildDatedEntityCandidate({
				id,
				previous,
				archived,
				autoMarkedThrough,
				palette,
				fields
			})
		);
		const baseBackdrops = active ? clearActiveBackdrop(data.backdrops, id) : data.backdrops;
		return {
			...data,
			backdrops: upsertById(baseBackdrops, backdrop),
			backdropDays: active ? setBackdropDays(data.backdropDays, id, [today]) : data.backdropDays
		};
	});
	return reply(c, findBackdrop(next, id));
}

export const backdropRoutes = apiRouter()
	.get('/backdrops', (c) => reply(c, { backdrops: c.get('store').readGlobals().backdrops }))
	.patch('/backdrops/days', async (c) => {
		const { backdropId, dates } = parseBody(patchDaysSchema, await readJson(c));
		const today = currentEraDay().date;
		c.get('store').updateBackdropDays([...dates, today], (data) => {
			if (backdropId !== null) findBackdrop(data, backdropId);
			const backdropDays = setBackdropDays(data.backdropDays, backdropId, dates);
			const todayOwner = backdropDays[today];
			const backdrops =
				dates.includes(today)
					? clearActiveBackdrop(data.backdrops, todayOwner)
					: data.backdrops;
			return { ...data, backdrops, backdropDays };
		});
		return noContent(c);
	})
	.get('/backdrops/:id', (c) => {
		const store = c.get('store');
		const id = resourceId(c.req.param('id'));
		const backdrop = findBackdrop(store.readGlobals(), id);
		const stays = backdropStays(store.readBackdropDays(), id);
		return reply(c, { ...backdrop, stays });
	})
	.put('/backdrops/:id', saveBackdrop)
	.patch('/backdrops/:id', saveBackdrop)
	.delete('/backdrops/:id', (c) => {
		c.get('store').deleteBackdrop(resourceId(c.req.param('id')));
		return noContent(c);
	});
