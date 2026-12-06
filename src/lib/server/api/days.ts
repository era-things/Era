import * as v from 'valibot';
import { normalizeEmoji, setDayEmoji } from '../../day-emojis';
import { setDayIcon } from '../../day-icons';
import { eraIconSchema } from '../../era-icons';
import { gitHubActivitySchema } from '../../github-activity';
import { setDayMeasure, validMeasureValue } from '../../measures';
import type { ScreenApp } from '../../screen-apps';
import {
	clearManualWidgetValue,
	isVisible,
	removeWidgetValue,
	setAutomatedWidgetValue,
	setWidgetValue
} from '../../widget-data';
import { WIDGETS, automatedExtraFor, widgetFor } from '../../widgets';
import {
	apiRouter,
	dayKey,
	invalid,
	measureFor,
	noContent,
	object,
	parseBody,
	readJson,
	reply,
	resourceId,
	type ApiContext
} from './shared';
import { dayWidget, parseWidget, widgetId } from './widget-values';

const measureValueBody = v.strictObject({ value: v.unknown() });
const emojiBody = v.strictObject({
	emoji: v.nullable(v.string('Expected one emoji, or null.'))
});
const iconBody = v.strictObject({ icon: v.nullable(eraIconSchema) });

async function writeDayWidget(c: ApiContext, source: 'manual' | 'automated') {
	let payload = await readJson(c);
	const date = dayKey(c.req.param('date'));
	const id = widgetId(c.req.param('id'));
	const extra = automatedExtraFor(id);
	let extraValue: ScreenApp[] | undefined;
	if (source === 'automated' && extra) {
		const fieldNames = widgetFor(id).fields.map((field) => field.name);
		const parsed = object(payload, [...fieldNames, extra.field], fieldNames);
		if (Object.hasOwn(parsed, extra.field)) {
			extraValue = parseBody(extra.schema, parsed[extra.field], extra.errorMessage, extra.field);
		}
		payload = Object.fromEntries(fieldNames.map((field) => [field, parsed[field]]));
	}
	const value = parseWidget(id, payload);
	const data = c.get('store').updateDay(date, (current) => {
		const setValue = source === 'automated' ? setAutomatedWidgetValue : setWidgetValue;
		const next = setValue(current, date, id, value);
		return extra && extraValue !== undefined
			? {
					...next,
					[extra.section]: { ...next[extra.section], [date]: extraValue }
				}
			: next;
	});
	return { data, date, id };
}

async function changeDayMeasure(c: ApiContext) {
	const method = c.req.method;
	const body = method === 'PUT' ? await readJson(c) : undefined;
	const date = dayKey(c.req.param('date'));
	const id = resourceId(c.req.param('id'));
	const payload = body === undefined ? undefined : parseBody(measureValueBody, body);
	const data = c.get('store').updateDay(date, (current) => {
		const measure = measureFor(current, id);
		if (payload && !validMeasureValue(measure.type, payload.value))
			invalid(
				measure.type === 'boolean'
					? 'Expected a boolean.'
					: 'Use a non-negative whole number, or null.',
				'value'
			);
		return {
			...current,
			measures: setDayMeasure(
				current.measures,
				date,
				id,
				payload?.value as number | boolean | null | undefined
			)
		};
	});
	return method === 'DELETE'
		? noContent(c)
		: reply(c, { date, id, attached: true, value: data.measures.days[date][id] });
}

export const dayRoutes = apiRouter()
	.get('/days/:date/github-activity', (c) => {
		const date = dayKey(c.req.param('date'));
		return reply(c, { date, value: c.get('store').readDay(date).githubActivity[date] ?? null });
	})
	.put('/days/:date/github-activity', async (c) => {
		const activity = parseBody(
			gitHubActivitySchema,
			await readJson(c),
			'Use non-negative whole counts, distinct repository names, and absolute HTTP or HTTPS repository URLs.'
		);
		const date = dayKey(c.req.param('date'));
		c.get('store').updateDay(date, (data) => ({
			...data,
			githubActivity: { ...data.githubActivity, [date]: activity }
		}));
		return noContent(c);
	})
	.get('/days/:date', (c) => {
		const date = dayKey(c.req.param('date'));
		const data = c.get('store').readDay(date);
		return reply(c, {
			date,
			emoji: data.emojis[date] ?? null,
			icon: data.dayIcons[date] ?? null,
			widgets: WIDGETS.filter((item) => isVisible(data, date, item.id)).map((item) =>
				dayWidget(data, date, item.id)
			),
			measures: Object.entries(data.measures.days[date] ?? {}).map(([id, value]) => ({
				id,
				value
			}))
		});
	})
	.get('/days/:date/widgets/:id', (c) => {
		const date = dayKey(c.req.param('date'));
		return reply(c, dayWidget(c.get('store').readDay(date), date, widgetId(c.req.param('id'))));
	})
	.put('/days/:date/widgets/:id', async (c) => {
		const { data, date, id } = await writeDayWidget(c, 'manual');
		return reply(c, dayWidget(data, date, id));
	})
	.put('/days/:date/widgets/:id/automated', async (c) => {
		await writeDayWidget(c, 'automated');
		return noContent(c);
	})
	.delete('/days/:date/widgets/:id/manual', (c) => {
		const date = dayKey(c.req.param('date'));
		const id = widgetId(c.req.param('id'));
		c.get('store').updateDay(date, (data) => clearManualWidgetValue(data, date, id));
		return noContent(c);
	})
	.delete('/days/:date/widgets/:id', (c) => {
		const date = dayKey(c.req.param('date'));
		const id = widgetId(c.req.param('id'));
		c.get('store').updateDay(date, (data) => removeWidgetValue(data, date, id));
		return noContent(c);
	})
	.get('/days/:date/measures/:id', (c) => {
		const date = dayKey(c.req.param('date'));
		const id = resourceId(c.req.param('id'));
		const data = c.get('store').readDay(date);
		measureFor(data, id);
		return reply(c, {
			date,
			id,
			attached: Object.hasOwn(data.measures.days[date] ?? {}, id),
			value: data.measures.days[date]?.[id] ?? null
		});
	})
	.put('/days/:date/measures/:id', changeDayMeasure)
	.delete('/days/:date/measures/:id', changeDayMeasure)
	.get('/days/:date/icon', (c) => {
		const date = dayKey(c.req.param('date'));
		return reply(c, { date, icon: c.get('store').readDay(date).dayIcons[date] ?? null });
	})
	.put('/days/:date/icon', async (c) => {
		const { icon } = parseBody(iconBody, await readJson(c));
		const date = dayKey(c.req.param('date'));
		c.get('store').updateDay(date, (data) => ({
			...data,
			dayIcons: setDayIcon(data.dayIcons, date, icon)
		}));
		return reply(c, { date, icon });
	})
	.get('/days/:date/emoji', (c) => {
		const date = dayKey(c.req.param('date'));
		return reply(c, { date, emoji: c.get('store').readDay(date).emojis[date] ?? null });
	})
	.put('/days/:date/emoji', async (c) => {
		const payload = parseBody(
			emojiBody,
			await readJson(c),
			'Expected one emoji, or null.',
			'emoji'
		);
		const date = dayKey(c.req.param('date'));
		const emoji = payload.emoji === null ? '' : normalizeEmoji(payload.emoji);
		if (emoji === null) invalid('Expected one emoji, or null.', 'emoji');
		c.get('store').updateDay(date, (data) => ({
			...data,
			emojis: setDayEmoji(data.emojis, date, emoji)
		}));
		return reply(c, { date, emoji: emoji || null });
	});
